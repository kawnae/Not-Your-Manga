/**
 * Isomorphic bridge so `router.tsx` can read a request-scoped CSP nonce
 * without importing server-only AsyncLocalStorage into the client bundle.
 *
 * Server middleware registers the real getter; the client always gets undefined
 * (hydration scripts read the nonce from meta[property=csp-nonce] instead).
 */

type NonceGetter = () => string | undefined;

let getter: NonceGetter = () => undefined;

export function registerSsrNonceGetter(next: NonceGetter): void {
  getter = next;
}

export function getSsrNonceForRouter(): string | undefined {
  try {
    return getter();
  } catch {
    return undefined;
  }
}
