/**
 * RPC argument builders for media finalization.
 * Checksum is omitted until server-verified SHA-256 exists — DB stores NULL.
 */

export type FinalizeCoverRpcArgs = {
  p_cover_id: string;
  p_final_object_key: string;
  p_file_size_bytes: number;
  p_width: number;
  p_height: number;
  p_etag: string;
  p_activate: boolean;
};

export type FinalizeChapterPageRpcArgs = {
  p_page_id: string;
  p_final_object_key: string;
  p_file_size_bytes: number;
  p_width: number;
  p_height: number;
  p_etag: string;
};

export function buildFinalizeCoverRpcArgs(input: {
  coverId: string;
  finalObjectKey: string;
  fileSizeBytes: number;
  width: number;
  height: number;
  etag: string | null;
  activate: boolean;
}): FinalizeCoverRpcArgs {
  return {
    p_cover_id: input.coverId,
    p_final_object_key: input.finalObjectKey,
    p_file_size_bytes: input.fileSizeBytes,
    p_width: input.width,
    p_height: input.height,
    p_etag: input.etag ?? "",
    p_activate: input.activate,
  };
}

export function buildFinalizeChapterPageRpcArgs(input: {
  pageId: string;
  finalObjectKey: string;
  fileSizeBytes: number;
  width: number;
  height: number;
  etag: string | null;
}): FinalizeChapterPageRpcArgs {
  return {
    p_page_id: input.pageId,
    p_final_object_key: input.finalObjectKey,
    p_file_size_bytes: input.fileSizeBytes,
    p_width: input.width,
    p_height: input.height,
    p_etag: input.etag ?? "",
  };
}

export function rpcArgsContainChecksum(args: Record<string, unknown>): boolean {
  return Object.prototype.hasOwnProperty.call(args, "p_checksum_sha256");
}
