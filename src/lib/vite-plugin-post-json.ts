/**
 * vite-plugin-post-json
 *
 * At the end of every production build this plugin writes one JSON file per
 * blog post into `dist/client/posts/<slug>.json`:
 *
 *   { "contentHtml": "<h2>…</h2><pre><code class=\"hljs-keyword\">…</code></pre>" }
 *
 * Cloudflare Workers (via @cloudflare/vite-plugin) serves everything under
 * `dist/client` as static assets automatically — no Worker code involved.
 *
 * The blog post page fetches this file client-side with a plain `fetch()`.
 * Because the HTML string travels as a JSON response body (not embedded
 * inside a React SSR <script> tag), it is NEVER subject to React's
 * HTML-entity escaping and the double-escaping bug cannot occur.
 *
 * Dependencies: gray-matter, marked, marked-highlight, highlight.js
 * (all already in the project; none shipped to the browser).
 */

import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { marked, Renderer } from "marked";
import hljs from "highlight.js";
import type { Plugin } from "vite";

// ── marked setup ────────────────────────────────────────────────────────────
// We use a custom renderer instead of markedHighlight because markedHighlight
// receives code that marked has ALREADY HTML-escaped. By overriding the
// renderer directly we get the raw unescaped code text and can pass it
// straight to hljs — no double-escaping.

const renderer = new Renderer();

renderer.code = function ({ text, lang }) {
  const language = lang && hljs.getLanguage(lang) ? lang : "plaintext";
  const highlighted = hljs.highlight(text, { language }).value;
  const cls = `hljs language-${language}`;
  return `<pre><code class="${cls}">${highlighted}</code></pre>\n`;
};

marked.use({ renderer });

// ── helpers ──────────────────────────────────────────────────────────────────

function renderPost(raw: string): { slug: string; contentHtml: string } | null {
  const { data, content } = matter(raw);
  const slug: string = (data as { slug?: string }).slug ?? "";
  if (!slug) return null;

  // Fix Hashnode's non-standard image alignment syntax:
  // ![alt](url align="center") → ![alt](url)
  const cleaned = content.replace(
    /!\[([^\]]*)\]\(([^)]*?)\s+align="[^"]*"\)/g,
    "![$1]($2)",
  );

  const contentHtml = marked.parse(cleaned, { async: false }) as string;
  return { slug, contentHtml };
}

// ── plugin ───────────────────────────────────────────────────────────────────

export function postJsonPlugin(): Plugin {
  return {
    name: "vite-plugin-post-json",

    // Only runs during production builds, not dev server.
    closeBundle() {
      if (process.env.NODE_ENV !== "production") return;

      // This file lives at src/lib/vite-plugin-post-json.ts.
      // Use process.cwd() (the project root) for reliable paths regardless
      // of whether the config is loaded as CJS or ESM.
      const root = process.cwd();
      const postsDir = path.resolve(root, "src/posts");
      const outDir = path.resolve(root, "dist/client/posts");

      if (!fs.existsSync(postsDir)) {
        console.warn("[vite-plugin-post-json] posts dir not found:", postsDir);
        return;
      }

      fs.mkdirSync(outDir, { recursive: true });

      const mdFiles = fs.readdirSync(postsDir).filter((f) => f.endsWith(".md"));

      let count = 0;
      for (const file of mdFiles) {
        const raw = fs.readFileSync(path.join(postsDir, file), "utf-8");
        const result = renderPost(raw);
        if (!result) continue;

        const jsonPath = path.join(outDir, `${result.slug}.json`);
        fs.writeFileSync(
          jsonPath,
          JSON.stringify({ contentHtml: result.contentHtml }),
          "utf-8",
        );
        count++;
      }

      console.log(
        `[vite-plugin-post-json] wrote ${count} JSON files → dist/client/posts/`,
      );
    },
  };
}
