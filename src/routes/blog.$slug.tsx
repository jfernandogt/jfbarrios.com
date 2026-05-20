import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { postQueryOptions } from "@/lib/posts";
import blogCssUrl from "@/styles-blog.css?url";

/** Formats a date string in Spanish using the native Intl API.
 *  Replaces date-fns to avoid shipping ~13 KB of locale data. */
function formatDate(dateStr: string) {
  return new Intl.DateTimeFormat("es", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(dateStr));
}

export const Route = createFileRoute("/blog/$slug")({
  loader: async ({ context: { queryClient }, params: { slug } }) => {
    try {
      await queryClient.ensureQueryData(postQueryOptions(slug));
      return { slug };
    } catch {
      throw notFound();
    }
  },
  head: ({ loaderData }) => {
    // loaderData only has { slug } here — we can't read query cache in head().
    // SEO meta is set below via a separate hook if needed, but the title
    // is set dynamically in the component via document.title on the client.
    // For SSR we return empty meta and rely on the root layout defaults.
    return { meta: [] };
  },
  component: PostPage,
});

function PostPage() {
  const { slug } = Route.useParams();
  const { data: post } = useSuspenseQuery(postQueryOptions(slug));

  // Non-critical CSS: prose styles and hljs syntax highlighting tokens.
  // Injected as a <link> so Vite does NOT bundle it into the main CSS chunk,
  // keeping it off the render-blocking critical path for the home page.
  useEffect(() => {
    if (document.querySelector(`link[href="${blogCssUrl}"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = blogCssUrl;
    document.head.appendChild(link);
  }, []);

  // Fetch the pre-rendered HTML from the static JSON file generated at build time.
  // This bypasses TanStack's dehydration serialization entirely — the HTML string
  // goes directly from the JSON file → fetch() → dangerouslySetInnerHTML.
  const [contentHtml, setContentHtml] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/posts/${slug}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`Failed to load post content: ${r.status}`);
        return r.json() as Promise<{ contentHtml: string }>;
      })
      .then(({ contentHtml }) => {
        setContentHtml(contentHtml);
        setLoading(false);
      })
      .catch((err) => {
        console.error("[PostPage] Failed to fetch post HTML:", err);
        setLoading(false);
      });
  }, [slug]);

  // Set page title client-side for proper SEO on navigation
  useEffect(() => {
    if (post.seo?.title ?? post.title) {
      document.title = `${post.seo?.title ?? post.title} — Fernando Barrios`;
    }
  }, [post]);

  return (
    <article className="mx-auto max-w-3xl px-6 py-20">
      {/* Back link */}
      <Link
        to="/blog"
        className="mb-10 inline-flex items-center gap-2 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Todas las publicaciones
      </Link>

      {/* Cover image */}
      {post.coverImage && (
        <div className="mb-10 overflow-hidden rounded-xl border border-border/60">
          <img
            src={post.coverImage.url}
            alt={post.title}
            className="h-72 w-full object-cover"
            loading="eager"
          />
        </div>
      )}

      {/* Header */}
      <header className="mb-10 animate-fade-up space-y-4">
        {post.tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {post.tags.map((tag) => (
              <span
                key={tag.name}
                className="rounded-full border border-border bg-card/50 px-2.5 py-0.5 font-mono text-xs text-muted-foreground"
              >
                {tag.name}
              </span>
            ))}
          </div>
        )}
        <h1 className="font-display text-4xl font-bold leading-tight md:text-5xl">
          {post.title}
        </h1>
        <div className="flex items-center gap-4">
          {post.author.profilePicture && (
            <img
              src={post.author.profilePicture}
              alt={post.author.name}
              className="h-9 w-9 rounded-full object-cover"
              width={36}
              height={36}
            />
          )}
          <div className="flex items-center gap-3 font-mono text-xs text-muted-foreground">
            <span>{post.author.name}</span>
            <span>·</span>
            <time dateTime={post.publishedAt}>
              {formatDate(post.publishedAt)}
            </time>
            <span>·</span>
            <span>{post.readTimeInMinutes} min de lectura</span>
          </div>
        </div>
      </header>

      <hr className="mb-10 border-border/60" />

      {/* Post body */}
      {loading ? (
        // Loading skeleton while the JSON file is being fetched
        <div className="animate-pulse space-y-4">
          <div className="h-4 w-full rounded bg-muted" />
          <div className="h-4 w-5/6 rounded bg-muted" />
          <div className="h-4 w-4/6 rounded bg-muted" />
          <div className="mt-6 h-32 w-full rounded bg-muted" />
          <div className="h-4 w-full rounded bg-muted" />
          <div className="h-4 w-3/4 rounded bg-muted" />
        </div>
      ) : (
        /*
         * The HTML comes from a plain fetch() of a static JSON file.
         * It never passes through React's SSR serialization / TanStack's
         * dehydration — so HTML entities are never double-escaped.
         */
        <div
          className="prose animate-fade-up [animation-delay:120ms]"
          dangerouslySetInnerHTML={{ __html: contentHtml }}
        />
      )}
    </article>
  );
}
