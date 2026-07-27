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
import { type ReactNode } from "react";

import appCss from "../styles.css?url";
import { SiteFooter } from "../components/SiteFooter";
import { LegalNavLinks } from "../components/legal/LegalNavLinks";
import { Toaster } from "@/components/ui/sonner";
import type { AuthUser } from "@/lib/auth";
import { getRouteAccessContext } from "@/lib/auth/route-access.functions";
import { type RouteAccessSnapshot } from "@/lib/auth/route-access";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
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
            className="inline-flex items-center justify-center rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-foreground transition hover:opacity-90"
          >
            Go home
          </Link>
        </div>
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
            className="inline-flex items-center justify-center rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-foreground transition hover:opacity-90"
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
      </div>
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
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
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
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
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
  const { isReader, isAdmin } = useRouterState({
    select: (s) => ({
      isReader: s.matches.some(
        (m) => m.routeId === "/manga/$slug/chapter/$chapterId",
      ),
      isAdmin: s.location.pathname.startsWith("/admin"),
    }),
  });

  return (
    <QueryClientProvider client={queryClient}>
      <Toaster />
      <Outlet />
      {!isReader && !isAdmin && <SiteFooter />}
      {(isReader || isAdmin) && (
        <div className="border-t border-border bg-background px-4 py-3 text-xs text-muted-foreground sm:px-6">
          <LegalNavLinks className="mx-auto flex max-w-7xl flex-wrap gap-4 font-meta" />
        </div>
      )}
    </QueryClientProvider>
  );
}
