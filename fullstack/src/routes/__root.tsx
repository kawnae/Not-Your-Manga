import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { CookieConsentBanner } from "@/components/CookieConsentBanner";
import {
  RoutePendingScreen,
  isAdminPortalPath,
} from "@/components/RoutePendingLoader";
import { PublicPageShell } from "@/components/PublicPageShell";
import { Toaster } from "@/components/ui/sonner";
import type { AuthUser } from "@/lib/auth";
import { getRouteAccessContext } from "@/lib/auth/route-access.functions";
import {
  invalidateRouteAccessCache,
  readRouteAccessCache,
  writeRouteAccessCache,
} from "@/lib/auth/route-access-cache";
import { type RouteAccessSnapshot } from "@/lib/auth/route-access";
import { NOINDEX_ROBOTS, toAbsolutePublicUrl } from "@/lib/seo/public-url";
import { getSsrNonceForRouter } from "@/lib/security/ssr-nonce-bridge";
import { subscribeToSystemThemeChanges } from "@/lib/theme";

// Runs once, before paint. Live System-mode updates are handled by
// `subscribeToSystemThemeChanges` after hydration. Keep the storage key and
// theme colours aligned with `src/lib/theme.ts`.
const THEME_BOOTSTRAP_SCRIPT = `(function(){var k="notyourmanga-theme-v2",legacy="notyourmanga-theme",s=null,t="light";try{try{localStorage.removeItem(legacy)}catch(e){}try{s=localStorage.getItem(k)}catch(e){}if(s==="light"||s==="dark")t=s;else if(matchMedia("(prefers-color-scheme: dark)").matches)t="dark"}catch(e){}var r=document.documentElement;r.dataset.themePreference=s==="light"||s==="dark"?s:"system";r.classList.toggle("dark",t==="dark");r.style.colorScheme=t;try{var m=document.querySelector('meta[name="theme-color"]:not([media])');if(!m){m=document.createElement("meta");m.name="theme-color";document.head.appendChild(m)}m.content=t==="dark"?"#1D1D1D":"#FFFDFA"}catch(e){}})();`;

function ThemeSync() {
  useEffect(() => subscribeToSystemThemeChanges(), []);
  return null;
}

function NotFoundComponent() {
  return (
    <AppProviders>
      <PublicPageShell>
        <div className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-16">
          <img
            src="/brand/404-blueprint.svg"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 w-[min(96vw,58rem)] max-w-none -translate-x-1/2 -translate-y-1/2 select-none opacity-70 dark:opacity-25"
          />
          <main
            id="main-content"
            className="relative z-10 mx-auto max-w-lg text-center"
          >
            <h1 className="font-display text-3xl font-semibold text-[var(--nym-light-deep)] dark:text-foreground sm:text-4xl">
              Page not found.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-[var(--nym-light-deep)]/85 dark:text-muted-foreground sm:text-base">
              It may have been removed, renamed, or never added to the
              collection. Head back home and find something worth reading.
            </p>
            <div className="mt-8">
              <Link
                to="/"
                className="inline-flex items-center justify-center rounded-md bg-[#18181B] px-5 py-2.5 text-sm font-medium text-white transition hover:opacity-90 dark:bg-white dark:text-[#18181B]"
              >
                Return home
              </Link>
            </div>
          </main>
        </div>
      </PublicPageShell>
    </AppProviders>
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
              invalidateRouteAccessCache();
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
  beforeLoad: async ({ location }) => {
    const cached = readRouteAccessCache(location.pathname);
    if (cached) {
      return { routeAccess: cached, user: cached.user };
    }

    const routeAccess = await getRouteAccessContext();
    writeRouteAccessCache(location.pathname, routeAccess);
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
      // theme-color is owned by the bootstrap / applyTheme so it tracks the
      // selected site theme before first paint.
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "canonical", href: toAbsolutePublicUrl("/") },
      {
        rel: "icon",
        href: "/brand/nym-logo-light.svg",
        type: "image/svg+xml",
      },
      { rel: "icon", href: "/favicon.ico", sizes: "any" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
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
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }}
        />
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
  return (
    <AppProviders>
      <Outlet />
    </AppProviders>
  );
}

function AppProviders({ children }: { children: ReactNode }) {
  const { queryClient, user, routeAccess } = Route.useRouteContext();
  const { isLoading, pathname, resolvedPathname } = useRouterState({
    select: (state) => ({
      isLoading: state.isLoading,
      pathname: state.location.pathname,
      resolvedPathname: state.resolvedLocation?.pathname,
    }),
  });
  const isLibraryTabLoading =
    isLoading && pathname === "/library" && resolvedPathname === "/library";
  const showAdminShell =
    isAdminPortalPath(pathname) && routeAccess.state === "complete_admin";

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeSync />
      <Toaster />
      {isLoading ? (
        isLibraryTabLoading ? (
          <>
            {children}
            <CookieConsentBanner />
          </>
        ) : (
          <RoutePendingScreen user={user} showAdminShell={showAdminShell} />
        )
      ) : (
        <>
          {children}
          <CookieConsentBanner />
        </>
      )}
    </QueryClientProvider>
  );
}
