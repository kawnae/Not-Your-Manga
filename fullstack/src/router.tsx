import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { SIGNED_OUT_ROUTE_ACCESS } from "@/lib/auth/route-access";
import { getSsrNonceForRouter } from "@/lib/security/ssr-nonce-bridge";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient();

  // Bridge request-scoped CSP nonce into TanStack Router SSR scripts.
  // Start accepts RequestOptions.context.nonce but does not currently assign it
  // onto router.options.ssr.nonce — without this, a CSP nonce header would be
  // fabricated and unused (unsafe). Middleware registers the ALS getter.
  const nonce = getSsrNonceForRouter();

  const router = createRouter({
    routeTree,
    context: {
      queryClient,
      user: null,
      routeAccess: SIGNED_OUT_ROUTE_ACCESS,
    },
    scrollRestoration: true,
    // Preload route modules + loader data on hover (desktop) and touchstart
    // (mobile). Discover redirects keep `preload: false` on their links.
    defaultPreload: "intent",
    // Reuse preloaded loader data briefly so a tap right after touchstart
    // does not repeat the same server round-trip.
    defaultPreloadStaleTime: 30_000,
    // Acknowledge slower navigations without flashing on fast ones.
    defaultPendingMs: 150,
    defaultPendingMinMs: 0,
    ...(nonce ? { ssr: { nonce } } : {}),
  });

  return router;
};
