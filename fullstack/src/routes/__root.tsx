import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { type ReactNode } from "react";

import appCss from "../styles.css?url";
import { Toaster } from "@/components/ui/sonner";
import type { AuthUser } from "@/lib/auth";
import { getRouteAccessContext } from "@/lib/auth/route-access.functions";
import { type RouteAccessSnapshot } from "@/lib/auth/route-access";
import { NOINDEX_ROBOTS, toAbsolutePublicUrl } from "@/lib/seo/public-url";
import { getSsrNonceForRouter } from "@/lib/security/ssr-nonce-bridge";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <main id="main-content" className="max-w-md text-center">
        <p className="font-meta text-xs uppercase tracking-widest text-muted-foreground">
          404
        </p>
        <h1 className="mt-3 font-display text-2xl font-semibold text-foreground">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90"
          >
            Go home
          </Link>
        </div>
      </main>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <main id="main-content" className="max-w-md text-center">
        <h1 className="font-display text-xl font-semibold text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try again or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-border bg-background px-4 py-2 text-sm font-medium text-foreground transition hover:bg-surface"
          >
            Go home
          </a>
        </div>
      </main>
    </div>
  );
}

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
  user: AuthUser | null;
  routeAccess: RouteAccessSnapshot;
}>()({
  beforeLoad: async () => {
    const routeAccess = await getRouteAccessContext();
    return { routeAccess, user: routeAccess.user };
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "device-width, initial-scale=1" },
      { title: "NotYourManga — Calm manga reading" },
      {
        name: "description",
        content:
          "NotYourManga is a minimalist manga reading platform. Browse, bookmark, and read your library in a calm, distraction-free interface.",
      },
      { name: "author", content: "NotYourManga" },
      { property: "og:site_name", content: "NotYourManga" },
      { property: "og:title", content: "NotYourManga — Calm manga reading" },
      {
        property: "og:description",
        content: "A minimalist manga reading platform designed for daily use.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: toAbsolutePublicUrl("/") },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "color-scheme", content: "light dark" },
      {
        name: "theme-color",
        content: "#FFFDFA",
        media: "(prefers-color-scheme: light)",
      },
      {
        name: "theme-color",
        content: "#1D1D1D",
        media: "(prefers-color-scheme: dark)",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "canonical", href: toAbsolutePublicUrl("/") },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      {
        rel: "preconnect",
        href: "https://fonts.gstatic.com",
        crossOrigin: "anonymous",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Source+Sans+3:wght@400;500;600&display=swap",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Story+Script&text=NotYourManga&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  // Same request nonce used by TanStack SSR scripts. Required so this classic
  // parser-inserted script remains trusted under script-src 'strict-dynamic'.
  const nonce =
    typeof document === "undefined"
      ? getSsrNonceForRouter()
      : (document
          .querySelector('meta[property="csp-nonce"]')
          ?.getAttribute("content") ?? undefined);

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/*
          Sync classic script (no async/defer). React may hoist stylesheets above
          this tag via resource precedence; the script still blocks parsing and
          runs before body paint so the theme is applied before the first frame.
          Nonce is required under script-src 'strict-dynamic'.
        */}
        <script src="/theme-bootstrap.js" nonce={nonce} />
        <HeadContent />
      </head>
      <body>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-soft focus:outline-none focus:ring-2 focus:ring-accent"
        >
          Skip to content
        </a>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <Toaster />
      <Outlet />
    </QueryClientProvider>
  );
}
