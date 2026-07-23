import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { createClient } from "./server";
import { getPublicSupabaseEnv } from "./env";

const testResultSchema = z.object({
  ok: z.boolean(),
  message: z.string(),
  urlHost: z.string().optional(),
});

export type SupabaseConnectionTestResult = z.infer<typeof testResultSchema>;

/**
 * Lightweight server-only check that the Supabase URL + publishable key work.
 * Does not require database tables.
 */
export const testSupabaseConnection = createServerFn({ method: "GET" }).handler(
  async (): Promise<SupabaseConnectionTestResult> => {
    try {
      const { VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY } =
        getPublicSupabaseEnv();
      const urlHost = new URL(VITE_SUPABASE_URL).host;

      const healthResponse = await fetch(
        `${VITE_SUPABASE_URL}/auth/v1/health`,
        {
          headers: {
            apikey: VITE_SUPABASE_PUBLISHABLE_KEY,
            Authorization: `Bearer ${VITE_SUPABASE_PUBLISHABLE_KEY}`,
          },
        },
      );

      if (!healthResponse.ok) {
        return testResultSchema.parse({
          ok: false,
          message: `Auth health check failed with HTTP ${healthResponse.status}`,
          urlHost,
        });
      }

      // Also exercise the cookie-aware SSR client construction.
      const supabase = createClient();
      const { error } = await supabase.auth.getSession();

      if (error) {
        return testResultSchema.parse({
          ok: false,
          message: error.message,
          urlHost,
        });
      }

      return testResultSchema.parse({
        ok: true,
        message: "Connected to Supabase",
        urlHost,
      });
    } catch (error) {
      return testResultSchema.parse({
        ok: false,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  },
);
