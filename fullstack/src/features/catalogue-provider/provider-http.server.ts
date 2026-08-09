import { CatalogueProviderError } from "./provider.types.ts";

export type ProviderHttpOptions = {
  timeoutMs?: number;
  maxAttempts?: number;
  fetchImpl?: typeof fetch;
};

const DEFAULT_TIMEOUT_MS = 8_000;
const DEFAULT_MAX_ATTEMPTS = 2;
const MAX_RETRY_AFTER_SECONDS = 30;

function retryAfterSeconds(response: Response): number | null {
  const value = response.headers.get("retry-after");
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds))
    return Math.max(0, Math.min(seconds, MAX_RETRY_AFTER_SECONDS));
  const date = Date.parse(value);
  if (Number.isNaN(date)) return null;
  return Math.max(
    0,
    Math.min(Math.ceil((date - Date.now()) / 1_000), MAX_RETRY_AFTER_SECONDS),
  );
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Bounded provider request primitive for approved adapters. It applies
 * a timeout, one conservative retry for transient failures, and Retry-After.
 * Callers validate the returned payload with a provider-specific Zod schema.
 */
export async function providerJsonRequest<T>(
  url: string,
  init: RequestInit = {},
  options: ProviderHttpOptions = {},
): Promise<T> {
  if (!url.startsWith("https://")) {
    throw new CatalogueProviderError(
      "PROVIDER_BAD_RESPONSE",
      "Provider URLs must use HTTPS.",
    );
  }

  const request = options.fetchImpl ?? fetch;
  const attempts = Math.max(
    1,
    Math.min(options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS, 3),
  );
  const timeoutMs = Math.max(
    250,
    Math.min(options.timeoutMs ?? DEFAULT_TIMEOUT_MS, 20_000),
  );

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await request(url, {
        ...init,
        signal: controller.signal,
        headers: { accept: "application/json", ...init.headers },
      });
      const retryAfter = retryAfterSeconds(response);

      if (response.status === 429) {
        if (attempt < attempts) {
          await wait((retryAfter ?? 1) * 1_000);
          continue;
        }
        throw new CatalogueProviderError(
          "PROVIDER_RATE_LIMITED",
          "The catalogue provider is rate limited. Please try again shortly.",
          { retryAfterSeconds: retryAfter },
        );
      }

      if (response.status >= 500 && attempt < attempts) {
        await wait(150 * attempt);
        continue;
      }
      if (!response.ok) {
        throw new CatalogueProviderError(
          "PROVIDER_UNAVAILABLE",
          "The catalogue provider could not complete the request.",
        );
      }

      try {
        return (await response.json()) as T;
      } catch (cause) {
        throw new CatalogueProviderError(
          "PROVIDER_BAD_RESPONSE",
          "The catalogue provider returned an invalid response.",
          { cause },
        );
      }
    } catch (cause) {
      if (cause instanceof CatalogueProviderError) throw cause;
      if (cause instanceof DOMException && cause.name === "AbortError") {
        if (attempt < attempts) continue;
        throw new CatalogueProviderError(
          "PROVIDER_TIMEOUT",
          "The catalogue provider took too long to respond.",
          { cause },
        );
      }
      if (attempt >= attempts) {
        throw new CatalogueProviderError(
          "PROVIDER_UNAVAILABLE",
          "The catalogue provider is temporarily unavailable.",
          { cause },
        );
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new CatalogueProviderError(
    "PROVIDER_UNAVAILABLE",
    "The catalogue provider is unavailable.",
  );
}
