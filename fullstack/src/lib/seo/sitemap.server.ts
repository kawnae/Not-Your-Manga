import { createClient } from "@supabase/supabase-js";

import { getPublicSupabaseEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database.generated";

import { escapeXml, getProductionAppUrl } from "./public-url.ts";

function formatLastmod(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime()))
    return new Date().toISOString().slice(0, 10);
  return date.toISOString().slice(0, 10);
}

/**
 * Cookie-free publishable-key client for public sitemap reads.
 * Must not use the SSR cookie adapter — /sitemap.xml is served from
 * server.ts before TanStack Start's request ALS is established.
 */
function createPublicSitemapClient() {
  const { VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY } =
    getPublicSupabaseEnv();
  return createClient<Database>(
    VITE_SUPABASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
}

async function listMaterializedMangaSitemapEntries(): Promise<
  Array<{ slug: string; updatedAt: string }>
> {
  const supabase = createPublicSitemapClient();
  const { data, error } = await supabase
    .from("manga")
    .select("slug, updated_at")
    .order("updated_at", { ascending: false });

  if (error) {
    throw new Error("Could not load materialized manga for sitemap.");
  }

  return (data ?? []).map((row) => ({
    slug: row.slug,
    updatedAt: row.updated_at,
  }));
}

export async function buildSitemapXml(): Promise<string> {
  const entries = await listMaterializedMangaSitemapEntries();
  const homepage = getProductionAppUrl();
  const urls = [
    `<url><loc>${escapeXml(homepage)}</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`,
    `<url><loc>${escapeXml(`${homepage}/browse`)}</loc><changefreq>daily</changefreq><priority>0.8</priority></url>`,
    `<url><loc>${escapeXml(`${homepage}/search`)}</loc><changefreq>weekly</changefreq><priority>0.6</priority></url>`,
    `<url><loc>${escapeXml(`${homepage}/information`)}</loc><changefreq>monthly</changefreq><priority>0.5</priority></url>`,
    ...entries.map((entry) => {
      const loc = `${homepage}/manga/${entry.slug}`;
      const lastmod = formatLastmod(entry.updatedAt);
      return `<url><loc>${escapeXml(loc)}</loc><lastmod>${lastmod}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`;
    }),
  ];

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}
