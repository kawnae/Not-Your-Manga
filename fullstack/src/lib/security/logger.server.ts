/**
 * Safe structured logger — never log secrets, tokens, PII, or signed URLs.
 */

const REDACTED = "[REDACTED]";

const SENSITIVE_KEY =
  /^(authorization|cookie|set-cookie|password|passwd|secret|token|otp|code|recovery|turnstile|cf-turnstile|presigned|signature|access[_-]?key|refresh[_-]?token|api[_-]?key|email|user[_-]?id|object[_-]?key|bucket)$/i;

const SENSITIVE_QUERY =
  /(?:^|[?&])(code|token|access_token|refresh_token|X-Amz-Signature|X-Amz-Credential|cf-turnstile-response)=/i;

export type SafeLogFields = {
  event: string;
  requestId?: string;
  stage?: string;
  routeCategory?: string;
  status?: number;
  providerCode?: string;
  count?: number;
  durationMs?: number;
  [key: string]: unknown;
};

export function sanitizeLogValue(key: string, value: unknown): unknown {
  if (SENSITIVE_KEY.test(key)) return REDACTED;
  if (typeof value === "string") {
    if (SENSITIVE_QUERY.test(value)) return redactUrl(value);
    if (looksLikeEmail(value)) return REDACTED;
    if (looksLikeJwt(value)) return REDACTED;
    if (looksLikePresignedUrl(value)) return REDACTED;
    return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  }
  if (Array.isArray(value)) {
    return value.map((item, index) => sanitizeLogValue(String(index), item));
  }
  if (value && typeof value === "object") {
    return sanitizeLogFields(value as Record<string, unknown>);
  }
  return value;
}

export function sanitizeLogFields(
  fields: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    out[key] = sanitizeLogValue(key, value);
  }
  return out;
}

export function redactUrl(raw: string): string {
  try {
    const url = new URL(raw, "https://nym.invalid");
    for (const key of Array.from(url.searchParams.keys())) {
      if (
        /code|token|signature|credential|turnstile|password|secret/i.test(key)
      ) {
        url.searchParams.set(key, REDACTED);
      }
    }
    // Drop userinfo
    url.username = "";
    url.password = "";
    if (raw.startsWith("/") || !raw.includes("://")) {
      return `${url.pathname}${url.search}${url.hash}`;
    }
    return url.toString();
  } catch {
    return REDACTED;
  }
}

function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function looksLikeJwt(value: string): boolean {
  return /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value);
}

function looksLikePresignedUrl(value: string): boolean {
  return (
    /X-Amz-Signature=/i.test(value) || /r2\.cloudflarestorage\.com/i.test(value)
  );
}

export function safeLog(
  level: "info" | "warn" | "error",
  fields: SafeLogFields,
): void {
  const payload = sanitizeLogFields(fields);
  const line = JSON.stringify(payload);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}
