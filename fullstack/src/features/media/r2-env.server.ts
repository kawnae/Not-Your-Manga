/**
 * Server-only R2 environment resolution.
 * Secrets must never be imported by client code.
 */

import { z } from "zod";

import {
  createBindingR2Adapter,
  createHybridR2Adapter,
  createS3ApiR2Adapter,
  type R2Adapter,
  type R2SigningConfig,
} from "./r2.server.ts";
import { mediaR2Unavailable, type MediaError } from "./media.errors.ts";

const signingEnvSchema = z.object({
  R2_ACCOUNT_ID: z.string().min(1),
  R2_BUCKET_NAME: z.string().min(1),
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
});

export type CloudflareEnv = {
  MEDIA_BUCKET?: unknown;
  R2_ACCOUNT_ID?: string;
  R2_BUCKET_NAME?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  APP_URL?: string;
  SUPABASE_SECRET_KEY?: string;
};

async function tryImportCloudflareEnv(): Promise<CloudflareEnv | null> {
  try {
    // Runtime-only module on Cloudflare Workers; absent in local Node tests.
    const mod = (await import(/* @vite-ignore */ "cloudflare:workers")) as {
      env?: CloudflareEnv;
    };
    return mod.env ?? null;
  } catch {
    return null;
  }
}

export function getR2SigningConfigSync(
  cf?: CloudflareEnv | null,
): R2SigningConfig | null {
  const raw = {
    R2_ACCOUNT_ID: cf?.R2_ACCOUNT_ID ?? process.env.R2_ACCOUNT_ID,
    R2_BUCKET_NAME: cf?.R2_BUCKET_NAME ?? process.env.R2_BUCKET_NAME,
    R2_ACCESS_KEY_ID: cf?.R2_ACCESS_KEY_ID ?? process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY:
      cf?.R2_SECRET_ACCESS_KEY ?? process.env.R2_SECRET_ACCESS_KEY,
  };
  const parsed = signingEnvSchema.safeParse(raw);
  if (!parsed.success) return null;
  return {
    accountId: parsed.data.R2_ACCOUNT_ID,
    bucketName: parsed.data.R2_BUCKET_NAME,
    accessKeyId: parsed.data.R2_ACCESS_KEY_ID,
    secretAccessKey: parsed.data.R2_SECRET_ACCESS_KEY,
  };
}

export async function getR2SigningConfig(): Promise<R2SigningConfig | null> {
  const cf = await tryImportCloudflareEnv();
  return getR2SigningConfigSync(cf);
}

export async function getMediaBucketAdapter(): Promise<
  { adapter: R2Adapter } | { error: MediaError }
> {
  const cf = await tryImportCloudflareEnv();
  const signing = getR2SigningConfigSync(cf);
  const bucket = cf?.MEDIA_BUCKET as
    Parameters<typeof createBindingR2Adapter>[0] | undefined;

  if (bucket && signing) {
    return { adapter: createHybridR2Adapter(bucket, signing) };
  }
  if (bucket) {
    return { adapter: createBindingR2Adapter(bucket) };
  }
  if (signing) {
    return { adapter: createS3ApiR2Adapter(signing) };
  }

  return { error: mediaR2Unavailable() };
}

export async function requireMediaBucketAdapter(): Promise<R2Adapter> {
  const result = await getMediaBucketAdapter();
  if ("error" in result) {
    throw result.error;
  }
  return result.adapter;
}

export async function requireR2SigningConfig(): Promise<R2SigningConfig> {
  const config = await getR2SigningConfig();
  if (!config) {
    throw mediaR2Unavailable();
  }
  return config;
}
