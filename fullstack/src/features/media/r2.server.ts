import { AwsClient } from "aws4fetch";

import type { MediaAllowedMimeType } from "./media.constants.ts";
import { PRESIGNED_UPLOAD_TTL_SECONDS } from "./media.constants.ts";
import { mediaR2Unavailable, type MediaError } from "./media.errors.ts";

export type R2ObjectInfo = {
  key: string;
  size: number;
  etag: string | null;
  httpMetadataContentType: string | null;
};

export type R2Adapter = {
  head(key: string): Promise<R2ObjectInfo | null>;
  getRange(
    key: string,
    start: number,
    endInclusive: number,
  ): Promise<Uint8Array | null>;
  getObjectBody(key: string): Promise<{
    body: ReadableStream | null;
    contentType: string | null;
    contentLength: number | null;
    etag: string | null;
  } | null>;
  copy(sourceKey: string, destinationKey: string): Promise<void>;
  delete(key: string): Promise<void>;
};

type R2BucketLike = {
  head(key: string): Promise<{
    size: number;
    etag?: string;
    httpEtag?: string;
    httpMetadata?: { contentType?: string };
  } | null>;
  get(
    key: string,
    options?: { range?: { offset: number; length: number } },
  ): Promise<{
    body: ReadableStream | null;
    arrayBuffer(): Promise<ArrayBuffer>;
    size?: number;
    etag?: string;
    httpEtag?: string;
    httpMetadata?: { contentType?: string };
  } | null>;
  put(
    key: string,
    value: ArrayBuffer | ReadableStream | string,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<unknown>;
  delete(key: string): Promise<void>;
};

function stripEtag(value: string | undefined | null): string | null {
  if (!value) return null;
  return value.replaceAll('"', "").trim() || null;
}

export function createBindingR2Adapter(bucket: R2BucketLike): R2Adapter {
  return {
    async head(key) {
      const obj = await bucket.head(key);
      if (!obj) return null;
      return {
        key,
        size: obj.size,
        etag: stripEtag(obj.httpEtag ?? obj.etag),
        httpMetadataContentType: obj.httpMetadata?.contentType ?? null,
      };
    },
    async getRange(key, start, endInclusive) {
      const length = endInclusive - start + 1;
      const obj = await bucket.get(key, {
        range: { offset: start, length },
      });
      if (!obj) return null;
      return new Uint8Array(await obj.arrayBuffer());
    },
    async getObjectBody(key) {
      const obj = await bucket.get(key);
      if (!obj) return null;
      return {
        body: obj.body,
        contentType: obj.httpMetadata?.contentType ?? null,
        contentLength: obj.size ?? null,
        etag: stripEtag(obj.httpEtag ?? obj.etag),
      };
    },
    async copy(sourceKey, destinationKey) {
      // Prefer streaming within the Worker over buffering entire objects.
      // Production promotion should use createHybridR2Adapter (S3 CopyObject).
      const source = await bucket.get(sourceKey);
      if (!source?.body) {
        throw mediaR2Unavailable("Source object missing during promotion.");
      }
      await bucket.put(destinationKey, source.body, {
        httpMetadata: {
          contentType: source.httpMetadata?.contentType,
        },
      });
    },
    async delete(key) {
      await bucket.delete(key);
    },
  };
}

/** In-memory adapter for unit tests — never used in production. */
export function createMemoryR2Adapter(
  initial: Map<
    string,
    { body: Uint8Array; contentType: string; etag: string }
  > = new Map(),
): R2Adapter & { store: typeof initial } {
  const store = initial;
  return {
    store,
    async head(key) {
      const item = store.get(key);
      if (!item) return null;
      return {
        key,
        size: item.body.byteLength,
        etag: item.etag,
        httpMetadataContentType: item.contentType,
      };
    },
    async getRange(key, start, endInclusive) {
      const item = store.get(key);
      if (!item) return null;
      return item.body.slice(start, endInclusive + 1);
    },
    async getObjectBody(key) {
      const item = store.get(key);
      if (!item) return null;
      return {
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(item.body);
            controller.close();
          },
        }),
        contentType: item.contentType,
        contentLength: item.body.byteLength,
        etag: item.etag,
      };
    },
    async copy(sourceKey, destinationKey) {
      const item = store.get(sourceKey);
      if (!item) throw mediaR2Unavailable();
      store.set(destinationKey, {
        body: new Uint8Array(item.body),
        contentType: item.contentType,
        etag: item.etag,
      });
    },
    async delete(key) {
      store.delete(key);
    },
  };
}

export type R2SigningConfig = {
  accountId: string;
  bucketName: string;
  accessKeyId: string;
  secretAccessKey: string;
};

function createAwsClient(config: R2SigningConfig): AwsClient {
  return new AwsClient({
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    service: "s3",
    region: "auto",
  });
}

function objectUrl(config: R2SigningConfig, key: string): URL {
  return new URL(
    `https://${config.accountId}.r2.cloudflarestorage.com/${config.bucketName}/${key}`,
  );
}

export async function createPresignedPutUrl(input: {
  config: R2SigningConfig;
  objectKey: string;
  contentType: MediaAllowedMimeType;
  expiresInSeconds?: number;
}): Promise<{ uploadUrl: string; expiresAt: Date } | { error: MediaError }> {
  try {
    const expiresIn = input.expiresInSeconds ?? PRESIGNED_UPLOAD_TTL_SECONDS;
    const expiresAt = new Date(Date.now() + expiresIn * 1000);
    const client = createAwsClient(input.config);
    const url = objectUrl(input.config, input.objectKey);
    url.searchParams.set("X-Amz-Expires", String(expiresIn));
    const signed = await client.sign(
      new Request(url, {
        method: "PUT",
        headers: {
          "Content-Type": input.contentType,
        },
      }),
      {
        aws: { signQuery: true },
      },
    );
    return { uploadUrl: signed.url, expiresAt };
  } catch {
    return { error: mediaR2Unavailable() };
  }
}

/**
 * S3-compatible adapter for local/dev when MEDIA_BUCKET binding is absent.
 * Uses short-lived signed requests — never exposes credentials to clients.
 */
export function createS3ApiR2Adapter(config: R2SigningConfig): R2Adapter {
  const client = createAwsClient(config);

  async function signedFetch(
    key: string,
    init: RequestInit,
  ): Promise<Response> {
    const url = objectUrl(config, key);
    const request = new Request(url, init);
    return client.fetch(request);
  }

  return {
    async head(key) {
      const response = await signedFetch(key, { method: "HEAD" });
      if (response.status === 404) return null;
      if (!response.ok) throw mediaR2Unavailable();
      const size = Number(response.headers.get("content-length") ?? "0");
      return {
        key,
        size,
        etag: stripEtag(response.headers.get("etag")),
        httpMetadataContentType: response.headers.get("content-type"),
      };
    },
    async getRange(key, start, endInclusive) {
      const response = await signedFetch(key, {
        method: "GET",
        headers: { Range: `bytes=${start}-${endInclusive}` },
      });
      if (response.status === 404) return null;
      if (!response.ok && response.status !== 206) throw mediaR2Unavailable();
      return new Uint8Array(await response.arrayBuffer());
    },
    async getObjectBody(key) {
      const response = await signedFetch(key, { method: "GET" });
      if (response.status === 404) return null;
      if (!response.ok) throw mediaR2Unavailable();
      return {
        body: response.body,
        contentType: response.headers.get("content-type"),
        contentLength:
          Number(response.headers.get("content-length") ?? "0") || null,
        etag: stripEtag(response.headers.get("etag")),
      };
    },
    async copy(sourceKey, destinationKey) {
      const url = objectUrl(config, destinationKey);
      const copySource = `/${config.bucketName}/${sourceKey}`;
      const response = await client.fetch(
        new Request(url, {
          method: "PUT",
          headers: {
            "x-amz-copy-source": copySource,
          },
        }),
      );
      if (!response.ok) throw mediaR2Unavailable();
    },
    async delete(key) {
      const response = await signedFetch(key, { method: "DELETE" });
      if (!response.ok && response.status !== 404) {
        throw mediaR2Unavailable();
      }
    },
  };
}

/**
 * Binding for reads/deletes + S3 CopyObject for staging→final promotion
 * so large chapter pages are not buffered through the Worker.
 */
export function createHybridR2Adapter(
  bucket: R2BucketLike,
  signing: R2SigningConfig,
): R2Adapter {
  const binding = createBindingR2Adapter(bucket);
  const s3 = createS3ApiR2Adapter(signing);
  return {
    head: (key) => binding.head(key),
    getRange: (key, start, end) => binding.getRange(key, start, end),
    getObjectBody: (key) => binding.getObjectBody(key),
    copy: (sourceKey, destinationKey) => s3.copy(sourceKey, destinationKey),
    delete: (key) => binding.delete(key),
  };
}
