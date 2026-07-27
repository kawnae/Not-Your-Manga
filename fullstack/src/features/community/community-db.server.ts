/**
 * Untyped helpers for community tables/RPCs until `npm run db:types` regenerates
 * database.generated.ts after the Task 15 migration is applied.
 */

import { createClient } from "@/lib/supabase/server.server";

export type CommunityDbClient = ReturnType<typeof createClient>;

/** Loose query builder for tables not yet in generated Database types. */
export type LooseQuery = {
  select: (
    columns?: string,
    options?: { count?: "exact" | "planned" | "estimated"; head?: boolean },
  ) => LooseQuery;
  insert: (
    values: Record<string, unknown> | Record<string, unknown>[],
  ) => LooseQuery;
  update: (values: Record<string, unknown>) => LooseQuery;
  eq: (column: string, value: unknown) => LooseQuery;
  neq: (column: string, value: unknown) => LooseQuery;
  in: (column: string, values: readonly unknown[]) => LooseQuery;
  is: (column: string, value: null) => LooseQuery;
  or: (filters: string) => LooseQuery;
  ilike: (column: string, pattern: string) => LooseQuery;
  order: (
    column: string,
    options?: { ascending?: boolean; nullsFirst?: boolean },
  ) => LooseQuery;
  range: (from: number, to: number) => LooseQuery;
  limit: (count: number) => LooseQuery;
  maybeSingle: () => Promise<{
    data: unknown;
    error: { message: string; code?: string } | null;
  }>;
  single: () => Promise<{
    data: unknown;
    error: { message: string; code?: string } | null;
  }>;
  then: Promise<{
    data: unknown;
    error: { message: string; code?: string } | null;
    count: number | null;
  }>["then"];
};

export type LooseRpc = (
  fn: string,
  args?: Record<string, unknown>,
) => Promise<{
  data: unknown;
  error: { message: string; code?: string } | null;
}>;

export function communityFrom(
  supabase: CommunityDbClient,
  table: string,
): LooseQuery {
  return (supabase as unknown as { from: (t: string) => LooseQuery }).from(
    table,
  );
}

export function communityRpc(supabase: CommunityDbClient): LooseRpc {
  return (supabase as unknown as { rpc: LooseRpc }).rpc.bind(supabase);
}
