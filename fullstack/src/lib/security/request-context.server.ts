import { AsyncLocalStorage } from "node:async_hooks";

export type SecurityRequestContext = {
  requestId: string;
  /** Per-request CSP nonce. Applied to router SSR scripts when present. */
  nonce: string;
};

const storage = new AsyncLocalStorage<SecurityRequestContext>();

export function runWithSecurityRequestContext<T>(
  context: SecurityRequestContext,
  fn: () => T,
): T {
  return storage.run(context, fn);
}

export function getSecurityRequestContext():
  SecurityRequestContext | undefined {
  return storage.getStore();
}

export function getRequestNonce(): string | undefined {
  return storage.getStore()?.nonce;
}

export function getRequestId(): string | undefined {
  return storage.getStore()?.requestId;
}
