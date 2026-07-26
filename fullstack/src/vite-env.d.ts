/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
  /** Optional public mirror of APP_URL for local tooling. Prefer APP_URL on the server. */
  readonly VITE_APP_URL?: string;
  /** Public Cloudflare Turnstile site key. */
  readonly VITE_TURNSTILE_SITE_KEY?: string;
  readonly VITE_PUBLIC_SUPPORT_EMAIL?: string;
  readonly VITE_PUBLIC_PRIVACY_EMAIL?: string;
  readonly VITE_PUBLIC_COPYRIGHT_EMAIL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare namespace NodeJS {
  interface ProcessEnv {
    VITE_SUPABASE_URL?: string;
    VITE_SUPABASE_PUBLISHABLE_KEY?: string;
    VITE_APP_URL?: string;
    /** Public app origin for auth redirects. Server-only preferred. */
    APP_URL?: string;
    /** CSP rollout mode. */
    CSP_MODE?: "report-only" | "enforce";
    /** Public Turnstile site key (also available as VITE_TURNSTILE_SITE_KEY). */
    TURNSTILE_SITE_KEY?: string;
    VITE_TURNSTILE_SITE_KEY?: string;
    /** Comma-separated hostnames accepted by Turnstile siteverify. */
    TURNSTILE_HOSTNAMES?: string;
    /** Local-only documented test-key adapter. Never enable in production. */
    TURNSTILE_USE_TEST_KEYS?: string;
    /** Server-only Turnstile secret. Never expose to the browser. */
    TURNSTILE_SECRET_KEY?: string;
    /** Server-only. Optional. Never expose to the browser. */
    SUPABASE_SECRET_KEY?: string;
    /** Public contact emails (not secrets). */
    PUBLIC_SUPPORT_EMAIL?: string;
    PUBLIC_PRIVACY_EMAIL?: string;
    PUBLIC_COPYRIGHT_EMAIL?: string;
    VITE_PUBLIC_SUPPORT_EMAIL?: string;
    VITE_PUBLIC_PRIVACY_EMAIL?: string;
    VITE_PUBLIC_COPYRIGHT_EMAIL?: string;
  }
}
