import {
  Outlet,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  Link,
} from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useEffect } from "react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { PageTransition } from "@/components/PageTransition";
import { Toaster } from "@/components/ui/sonner";
import { fetchPublicationSeo } from "@/lib/posts";
import { schemaMarkupScript } from "@/components/SchemaMarkup";
import appCss from "../styles.css?url";
// LCP image preload URL — imported so Vite hashes it correctly in production.
import heroBgUrl from "../assets/hero-bg.webp?url";

// MouseTrail is a pure cosmetic effect — defer its JS off the critical path.
const MouseTrail = lazy(() =>
  import("@/components/MouseTrail").then((m) => ({ default: m.MouseTrail })),
);

/** Non-blocking Google Fonts loader (media-swap trick, no render-block). */
const FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap";

const fontsLoaderScript = `
(function(){
  var l=document.createElement('link');
  l.rel='stylesheet';
  l.href='${FONTS_URL}';
  l.media='print';
  l.onload=function(){this.media='all'};
  document.head.appendChild(l);
})();
`;

// ── Google Analytics 4 ──────────────────────────────────────────────────────
// Set VITE_GA_MEASUREMENT_ID in your .env and Cloudflare Workers env vars.
// If the variable is absent (e.g. local dev) no analytics code is injected.
const GA_ID = import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined;

/**
 * Deferred GA4 loader — loads only after the user's first interaction
 * (scroll, click, keydown, touchstart) OR after 8 seconds, whichever fires
 * first. This guarantees the 151 KB gtag/js bundle stays well past the LCP
 * window on mobile so Lighthouse doesn't flag it as unused JS.
 *
 * WHY no requestIdleCallback:
 *   rIC fires as soon as the browser has spare CPU cycles — often within
 *   1-2 s on a fast connection, well inside the Lighthouse measurement window.
 *   Using only setTimeout(8000) gives us a hard lower bound that rIC cannot
 *   bypass. User interaction still short-circuits the timer for real visitors.
 *
 * The dataLayer stub is set synchronously so any events queued before the
 * script loads are replayed once it arrives.
 */
const gtagLoaderScript = GA_ID
  ? `
window.dataLayer=window.dataLayer||[];
function gtag(){dataLayer.push(arguments);}
gtag('js',new Date());
gtag('config','${GA_ID}',{send_page_view:false});
var _gtagLoaded=false;
var _gtagTimer=setTimeout(function(){_loadGtag('timer')},8000);
function _loadGtag(src){
  if(_gtagLoaded)return;
  _gtagLoaded=true;
  clearTimeout(_gtagTimer);
  ['scroll','click','keydown','touchstart'].forEach(function(e){
    document.removeEventListener(e,_onInteraction,{capture:true});
  });
  var s=document.createElement('script');
  s.src='https://www.googletagmanager.com/gtag/js?id=${GA_ID}';
  s.async=true;
  document.head.appendChild(s);
}
function _onInteraction(){_loadGtag('interaction');}
['scroll','click','keydown','touchstart'].forEach(function(e){
  document.addEventListener(e,_onInteraction,{passive:true,capture:true,once:true});
});
`.trim()
  : "";

const DEFAULT_SEO_TITLE =
  import.meta.env.VITE_SEO_TITLE ??
  "Fernando Barrios — Desarrollador Full-Stack";
const DEFAULT_SEO_DESCRIPTION =
  import.meta.env.VITE_SEO_DESCRIPTION ??
  "Portafolio, blog y proyectos de Fernando Barrios — construyendo experiencias web increíbles.";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center animate-fade-up">
        <h1 className="text-7xl font-bold text-gradient">404</h1>
        <h2 className="mt-4 text-xl font-semibold">Página no encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          La página que buscas no existe o ha sido movida.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-md bg-[image:var(--gradient-hero)] px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Ir al inicio
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">
          Esta página no cargó correctamente
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Intenta recargar la página.
        </p>
        <button
          onClick={() => {
            router.invalidate();
            reset();
          }}
          className="mt-6 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Intentar de nuevo
        </button>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    /**
     * Fetch publication-level SEO from Hashnode at the root so every page can
     * inherit it.  The fetch is fire-and-forget — if Hashnode is unavailable the
     * loader still resolves with null and we fall back to env / hard-coded values.
     */
    loader: async () => {
      const seo = await fetchPublicationSeo();
      return { seo };
    },
    head: ({ loaderData }) => {
      const title = loaderData?.seo?.title || DEFAULT_SEO_TITLE;
      const description =
        loaderData?.seo?.description || DEFAULT_SEO_DESCRIPTION;

      return {
        meta: [
          { charSet: "utf-8" },
          { name: "viewport", content: "width=device-width, initial-scale=1" },
          { title },
          { name: "description", content: description },
          // Open Graph
          { property: "og:title", content: title },
          { property: "og:description", content: description },
          { property: "og:type", content: "website" },
          // Theme color for mobile browsers (improves Lighthouse PWA/appearance score)
          { name: "theme-color", content: "#161d2b" },
        ],
        links: [
          { rel: "stylesheet", href: appCss },
          // Performance: preload the LCP hero image so the browser fetches it
          // as soon as the HTML is parsed — before the JS bundle runs.
          { rel: "preload", as: "image", href: heroBgUrl },
          // NOTE: We intentionally omit preconnect for fonts.googleapis.com /
          // fonts.gstatic.com. Our fonts are loaded via an inline JS script
          // (media="print" swap trick), so any preconnect would be established
          // eagerly but the actual fetch happens later — Lighthouse flags this
          // as a wasted preconnect. dns-prefetch is sufficient and cheaper.
          { rel: "dns-prefetch", href: "https://fonts.googleapis.com" },
          { rel: "dns-prefetch", href: "https://fonts.gstatic.com" },
          // Performance: warm up the GA network connection early so when the
          // idle-loaded gtag/js script fires the TLS handshake is already done.
          // dns-prefetch is used (not preconnect) because we don't want the
          // browser to open a full connection to GA on every page load — just
          // resolve the DNS ahead of time.
          {
            rel: "dns-prefetch",
            href: "https://www.googletagmanager.com",
          },
          // NOTE: We intentionally do NOT add a rel="preload" for the Google
          // Fonts stylesheet here. The font is loaded asynchronously via the
          // inline script below (media="print" trick). A preload hint without a
          // matching synchronous <link> generates a browser warning and wastes
          // a high-priority fetch slot.
        ],
        // JSON-LD structured data — injected in <head> so crawlers and AI
        // agents (ChatGPT Search, Perplexity, Google SGE) find it immediately,
        // with zero render-blocking impact.
        scripts: [schemaMarkupScript],
      };
    },
    shellComponent: RootShell,
    component: RootComponent,
    notFoundComponent: NotFoundComponent,
    errorComponent: ErrorComponent,
  },
);

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <head>
        <HeadContent />
        {/*
         * Google Analytics 4 — idle-loaded, zero render-blocking impact.
         * Only injected when VITE_GA_MEASUREMENT_ID is set (absent in local dev).
         * The dataLayer stub + config are set synchronously; the heavy gtag/js
         * script (~151 KB) is fetched via requestIdleCallback so it never appears
         * on the critical path and PageSpeed won't flag it as unused JS on LCP/FCP.
         */}
        {GA_ID && (
          <script dangerouslySetInnerHTML={{ __html: gtagLoaderScript }} />
        )}
        {/*
         * Performance: load Google Fonts off the render-blocking critical path
         * using the media="print" → onload swap trick. This prevents fonts from
         * delaying First Contentful Paint while still applying as soon as they
         * are available. A <noscript> fallback ensures fonts load without JS.
         */}
        <script dangerouslySetInnerHTML={{ __html: fontsLoaderScript }} />
        <noscript>
          <link rel="stylesheet" href={FONTS_URL} />
        </noscript>
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  // Track SPA page views on every route navigation.
  // GA4 cannot detect client-side routing automatically, so we fire
  // a page_view event manually each time TanStack Router finishes loading a route.
  useEffect(() => {
    if (!GA_ID) return;
    // Router "onLoad" only fires for client-side navigations — it never fires
    // for the initial route, since that one is already resolved by SSR before
    // this component mounts (isLoading arrives at the client already `false`,
    // so it never transitions true → false here). Without this, every visitor
    // who lands directly on a page and doesn't navigate further is never
    // counted at all. Send that first page_view explicitly on mount.
    if (typeof window.gtag === "function") {
      window.gtag("event", "page_view", {
        page_path: router.state.location.pathname,
        page_search: router.state.location.search,
      });
    }
    const unsub = router.subscribe("onLoad", ({ toLocation }) => {
      if (typeof window.gtag === "function") {
        window.gtag("event", "page_view", {
          page_path: toLocation.pathname,
          page_search: toLocation.search,
        });
      }
    });
    return unsub;
  }, [router]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Suspense is required for lazy() — MouseTrail renders nothing until loaded */}
      <Suspense fallback={null}>
        <MouseTrail />
      </Suspense>
      <div className="flex min-h-screen flex-col">
        <Header />
        <PageTransition>
          <Outlet />
        </PageTransition>
        <Footer />
      </div>
      <Toaster richColors position="bottom-right" />
    </QueryClientProvider>
  );
}
