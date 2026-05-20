import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import matter from "gray-matter";
import avatarUrl from "../assets/avatar.webp";

// ── Raw markdown (for frontmatter + brief + word-count only) ──────────────
// We read the raw files to extract frontmatter (title, slug, tags, etc.)
// and compute the post brief and reading time.
// The actual HTML content is generated at build time by vite-plugin-post-json
// and served as static /posts/<slug>.json files — never serialized through
// TanStack's dehydration pipeline.

const rawFiles = import.meta.glob("../posts/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

// ── Types ──────────────────────────────────────────────────────────────────

export interface Post {
  id: string;
  title: string;
  slug: string;
  brief: string;
  publishedAt: string;
  readTimeInMinutes: number;
  coverImage: { url: string } | null;
  tags: Array<{ name: string }>;
}

export interface PostDetail extends Post {
  author: { name: string; profilePicture: string };
  seo: { title: string; description: string } | null;
}

export interface PublicationSeo {
  title: string;
  description: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────

const AUTHOR = {
  name: "Fernando Barrios",
  profilePicture: avatarUrl,
} as const;

const WORDS_PER_MINUTE = 200;

/** Extract the first non-empty paragraph of plain text from markdown body. */
function extractBrief(markdown: string): string {
  const stripped = markdown.replace(/```[\s\S]*?```/g, "").trim();
  const firstPara = stripped.split(/\n\n+/)[0] ?? "";
  return firstPara
    .replace(/!\[.*?\]\(.*?\)/g, "") // images
    .replace(/\[([^\]]+)\]\(.*?\)/g, "$1") // links → text
    .replace(/[*_`#>]/g, "") // bold/italic/code/heading/blockquote chars
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 280);
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Parse a single raw markdown string into a PostDetail (no HTML content). */
function parsePost(raw: string): PostDetail {
  const { data, content } = matter(raw);

  const fm = data as {
    title?: string;
    seoTitle?: string;
    seoDescription?: string;
    datePublished?: string;
    cuid?: string;
    slug?: string;
    cover?: string;
    tags?: string;
  };

  const slug: string = fm.slug ?? "";
  const id: string = fm.cuid ?? slug;
  const title: string = fm.title ?? "";
  const publishedAt: string = fm.datePublished ?? new Date().toISOString();

  const tags: Array<{ name: string }> = fm.tags
    ? fm.tags
        .split(",")
        .map((t) => ({ name: t.trim() }))
        .filter((t) => t.name.length > 0)
    : [];

  const coverImage: { url: string } | null = fm.cover
    ? { url: fm.cover }
    : null;

  const brief = extractBrief(content);
  const readTimeInMinutes = Math.max(
    1,
    Math.ceil(countWords(content) / WORDS_PER_MINUTE),
  );

  const seo: { title: string; description: string } | null =
    fm.seoTitle || fm.seoDescription
      ? {
          title: fm.seoTitle ?? title,
          description: fm.seoDescription ?? brief,
        }
      : null;

  return {
    id,
    title,
    slug,
    brief,
    publishedAt,
    readTimeInMinutes,
    coverImage,
    tags,
    author: AUTHOR,
    seo,
  };
}

// ── Parsed posts cache (computed once at module load on the server) ────────

const allPosts: PostDetail[] = Object.entries(rawFiles)
  .flatMap(([filename, raw]) => {
    try {
      return [parsePost(raw)];
    } catch (err) {
      console.error(`[posts] Failed to parse ${filename}:`, err);
      return [];
    }
  })
  .sort(
    (a, b) =>
      new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  );

const postsBySlug = new Map<string, PostDetail>(
  allPosts.map((p) => [p.slug, p]),
);

// ── Server functions ───────────────────────────────────────────────────────

export const fetchPosts = createServerFn().handler(
  async (): Promise<Post[]> => {
    return allPosts.map(({ author: _author, seo: _seo, ...post }) => post);
  },
);

export const fetchPost = createServerFn()
  .inputValidator((slug: string) => slug)
  .handler(async ({ data: slug }): Promise<PostDetail> => {
    const post = postsBySlug.get(slug);
    if (!post) throw new Error(`Post not found: ${slug}`);
    return post;
  });

export const fetchPublicationSeo = createServerFn().handler(
  async (): Promise<PublicationSeo | null> => {
    return null;
  },
);

// ── Query options ──────────────────────────────────────────────────────────

export const postsQueryOptions = () =>
  queryOptions({
    queryKey: ["posts"],
    queryFn: () => fetchPosts(),
    staleTime: Infinity,
  });

export const postQueryOptions = (slug: string) =>
  queryOptions({
    queryKey: ["posts", slug],
    queryFn: () => fetchPost({ data: slug }),
    staleTime: Infinity,
  });

export const publicationSeoQueryOptions = () =>
  queryOptions({
    queryKey: ["posts", "publication", "seo"],
    queryFn: () => fetchPublicationSeo(),
    staleTime: Infinity,
  });
