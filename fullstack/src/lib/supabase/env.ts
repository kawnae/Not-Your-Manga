import { z } from "zod";

const publicEnvSchema = z.object({
  VITE_SUPABASE_URL: z.string().url(),
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});

const secretEnvSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(1),
});

export function getPublicSupabaseEnv() {
  const parsed = publicEnvSchema.safeParse({
    VITE_SUPABASE_URL:
      import.meta.env.VITE_SUPABASE_URL ?? process.env.VITE_SUPABASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY:
      import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  });

  if (!parsed.success) {
    throw new Error(
      `Missing or invalid public Supabase env: ${parsed.error.issues
        .map((issue) => issue.path.join("."))
        .join(", ")}`,
    );
  }

  return parsed.data;
}

export function getSecretSupabaseEnv() {
  if (typeof window !== "undefined") {
    throw new Error("SUPABASE_SECRET_KEY must never be read in the browser.");
  }

  const parsed = secretEnvSchema.safeParse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  });

  if (!parsed.success) {
    throw new Error(
      "Missing SUPABASE_SECRET_KEY. Set it in your server environment only.",
    );
  }

  return parsed.data;
}
