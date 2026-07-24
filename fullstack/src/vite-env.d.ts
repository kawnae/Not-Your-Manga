/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
  /** Optional public mirror of APP_URL for local tooling. Prefer APP_URL on the server. */
  readonly VITE_APP_URL?: string;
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
    /** Server-only. Optional. Never expose to the browser. */
    SUPABASE_SECRET_KEY?: string;
    /**
     * Server-only temporary admin UI preview gate.
     * Never prefix with VITE_. Default false. Not admin authorization.
     */
    ADMIN_UI_PREVIEW?: string;
  }
}
