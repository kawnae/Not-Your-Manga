import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GripVertical, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { AdminLoadingSkeleton } from "@/components/admin/AdminLoadingSkeleton";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  adminCatalogueQueryKeys,
  adminChapterQueryKeys,
} from "@/features/admin/catalogue/catalogue.query-keys";
import {
  MAX_PAGE_BYTES,
  MAX_PAGES_PER_BATCH,
} from "@/features/media/media.constants";
import {
  cancelMediaUpload,
  createChapterPageUploadIntent,
  deleteChapterPage,
  finalizeChapterPageUploadBatch,
  listChapterPagesAdmin,
  reorderChapterPages,
} from "@/features/media/media.functions";
import { mediaQueryKeys } from "@/features/media/media.query-keys";
import type { MediaPageView } from "@/features/media/media.types";
import {
  formatFileSize,
  naturalCompareFileName,
  newClientId,
  resolveFileMime,
  runConcurrentUploads,
} from "@/features/media/media.upload";
import { ADMIN_QUERY_STALE_TIME } from "@/lib/admin/query-options";
import { cn } from "@/lib/utils";

type ChapterPageManagerDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chapterId: string;
  chapterLabel: string;
};

type UploadPhase = "idle" | "uploading" | "finalizing" | "complete" | "failed";

function pageStatusTone(status: MediaPageView["status"]) {
  if (status === "ready") return "success" as const;
  if (status === "failed") return "danger" as const;
  return "neutral" as const;
}

export function ChapterPageManagerDialog({
  open,
  onOpenChange,
  chapterId,
  chapterLabel,
}: ChapterPageManagerDialogProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [replacePageId, setReplacePageId] = useState<string | null>(null);
  const [uploadPhase, setUploadPhase] = useState<UploadPhase>("idle");
  const [uploadProgress, setUploadProgress] = useState(0);

  const pagesQuery = useQuery({
    queryKey: mediaQueryKeys.pages(chapterId),
    staleTime: ADMIN_QUERY_STALE_TIME,
    queryFn: async () => {
      const result = await listChapterPagesAdmin({ data: { chapterId } });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    enabled: open && Boolean(chapterId),
  });

  const readyPages = useMemo(
    () => (pagesQuery.data ?? []).filter((page) => page.status === "ready"),
    [pagesQuery.data],
  );

  const displayPages = useMemo(() => {
    const pages = pagesQuery.data ?? [];
    if (orderedIds.length === 0) return pages;
    const byId = new Map(pages.map((page) => [page.id, page]));
    const ordered = orderedIds
      .map((id) => byId.get(id))
      .filter((page): page is MediaPageView => Boolean(page));
    const remaining = pages.filter((page) => !orderedIds.includes(page.id));
    return [...ordered, ...remaining];
  }, [pagesQuery.data, orderedIds]);

  function invalidate() {
    void queryClient.invalidateQueries({
      queryKey: mediaQueryKeys.pages(chapterId),
    });
    void queryClient.invalidateQueries({ queryKey: adminChapterQueryKeys.all });
    void queryClient.invalidateQueries({
      queryKey: adminCatalogueQueryKeys.manga(),
    });
    void queryClient.invalidateQueries({ queryKey: mediaQueryKeys.overview });
    setOrderedIds([]);
  }

  const reorderMutation = useMutation({
    mutationFn: async (orderedPageIds: string[]) => {
      const result = await reorderChapterPages({
        data: { chapterId, orderedPageIds },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      toast.success("Page order saved.");
      invalidate();
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "Could not reorder pages.",
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (pageId: string) => {
      const result = await deleteChapterPage({ data: { pageId } });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      toast.success("Page deleted.");
      invalidate();
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "Could not delete page.",
      );
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async (pageId: string) => {
      const result = await cancelMediaUpload({
        data: { kind: "page", id: pageId },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      toast.success("Upload cancelled.");
      invalidate();
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "Could not cancel upload.",
      );
    },
  });

  function reorder(fromId: string, toId: string) {
    const current =
      orderedIds.length > 0
        ? orderedIds
        : (pagesQuery.data ?? []).map((page) => page.id);
    const fromIndex = current.indexOf(fromId);
    const toIndex = current.indexOf(toId);
    if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return;
    const next = [...current];
    const [moved] = next.splice(fromIndex, 1);
    if (!moved) return;
    next.splice(toIndex, 0, moved);
    setOrderedIds(next);
  }

  function saveOrder() {
    const ids =
      orderedIds.length > 0 ? orderedIds : readyPages.map((page) => page.id);
    if (ids.length === 0) return;
    reorderMutation.mutate(ids);
  }

  async function uploadFiles(files: File[], startPageNumber?: number) {
    const sorted = [...files].sort((a, b) =>
      naturalCompareFileName(a.name, b.name),
    );
    if (sorted.length === 0) return;
    if (sorted.length > MAX_PAGES_PER_BATCH) {
      toast.error(`Upload at most ${MAX_PAGES_PER_BATCH} pages per batch.`);
      return;
    }

    for (const file of sorted) {
      const mime = resolveFileMime(file);
      if (!mime) {
        toast.error(`${file.name}: use JPEG, PNG, or WebP.`);
        return;
      }
      if (file.size > MAX_PAGE_BYTES) {
        toast.error(`${file.name} exceeds 12 MB.`);
        return;
      }
    }

    const basePageNumber =
      startPageNumber ??
      (readyPages.length > 0
        ? Math.max(...readyPages.map((page) => page.pageNumber)) + 1
        : 1);

    const fileEntries = sorted.map((file, index) => ({
      clientId: newClientId(),
      file,
      fileName: file.name,
      contentType: resolveFileMime(file)!,
      byteSize: file.size,
      pageNumber: basePageNumber + index,
    }));

    setUploadPhase("uploading");
    setUploadProgress(0);
    const reservedPageIds: string[] = [];

    try {
      const intentResult = await createChapterPageUploadIntent({
        data: {
          chapterId,
          files: fileEntries.map(
            ({ clientId, fileName, contentType, byteSize, pageNumber }) => ({
              clientId,
              fileName,
              contentType,
              byteSize,
              pageNumber,
            }),
          ),
        },
      });
      if (!intentResult.ok) throw new Error(intentResult.error.message);

      const uploadPairs = intentResult.data.items.map((item, index) => {
        reservedPageIds.push(item.pageId);
        const fileEntry = fileEntries[index];
        if (!fileEntry) throw new Error("Upload batch mismatch.");
        return { file: fileEntry.file, upload: item.upload };
      });

      const failedIndices = await runConcurrentUploads(uploadPairs, {
        onProgress: (completed, total) => {
          setUploadProgress(Math.round((completed / total) * 80));
        },
      });

      if (failedIndices.length > 0) {
        throw new Error(`${failedIndices.length} page(s) failed to upload.`);
      }

      setUploadPhase("finalizing");
      setUploadProgress(90);

      const finalizeResult = await finalizeChapterPageUploadBatch({
        data: {
          chapterId,
          pageIds: intentResult.data.items.map((item) => item.pageId),
        },
      });
      if (!finalizeResult.ok) throw new Error(finalizeResult.error.message);

      if (finalizeResult.data.failedPageIds.length > 0) {
        throw new Error(
          `${finalizeResult.data.failedPageIds.length} page(s) failed finalization.`,
        );
      }

      setUploadPhase("complete");
      setUploadProgress(100);
      toast.success(`${sorted.length} page(s) uploaded.`);
      invalidate();
    } catch (error) {
      setUploadPhase("failed");
      for (const pageId of reservedPageIds) {
        try {
          await cancelMediaUpload({ data: { kind: "page", id: pageId } });
        } catch {
          /* best-effort */
        }
      }
      toast.error(
        error instanceof Error ? error.message : "Page upload failed.",
      );
    } finally {
      setTimeout(() => {
        setUploadPhase("idle");
        setUploadProgress(0);
      }, 800);
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (replaceInputRef.current) replaceInputRef.current.value = "";
      setReplacePageId(null);
    }
  }

  async function replacePage(page: MediaPageView, file: File) {
    const deleteResult = await deleteChapterPage({ data: { pageId: page.id } });
    if (!deleteResult.ok) {
      toast.error(deleteResult.error.message);
      return;
    }
    await uploadFiles([file], page.pageNumber);
  }

  const orderDirty =
    orderedIds.length > 0 &&
    orderedIds.join(",") !== readyPages.map((page) => page.id).join(",");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-semibold">Manage pages</DialogTitle>
          <DialogDescription>
            Upload, reorder, replace, or delete pages for {chapterLabel}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="page-batch-upload">Add pages</Label>
            <input
              ref={fileInputRef}
              id="page-batch-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="block w-full text-sm"
              disabled={
                uploadPhase === "uploading" || uploadPhase === "finalizing"
              }
              onChange={(event) => {
                const list = event.target.files;
                if (list && list.length > 0) {
                  void uploadFiles(Array.from(list));
                }
              }}
            />
            <p className="font-meta text-xs text-muted-foreground">
              Multi-select supported. Files are ordered naturally by filename.
              Up to {MAX_PAGES_PER_BATCH} pages per batch, 12 MB each.
            </p>
          </div>

          {uploadPhase !== "idle" ? (
            <div className="space-y-2" aria-live="polite">
              <div className="flex items-center justify-between gap-2">
                <p className="font-meta text-xs uppercase tracking-wider text-muted-foreground">
                  Upload progress
                </p>
                <AdminStatusBadge label={uploadPhase} />
              </div>
              <Progress value={uploadProgress} />
            </div>
          ) : null}

          <input
            ref={replaceInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              const page = displayPages.find(
                (item) => item.id === replacePageId,
              );
              if (file && page) void replacePage(page, file);
            }}
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-meta text-xs uppercase tracking-wider text-muted-foreground">
                Pages ({displayPages.length})
              </p>
              {orderDirty ? (
                <Button
                  type="button"
                  size="sm"
                  className="min-h-11"
                  disabled={reorderMutation.isPending}
                  onClick={saveOrder}
                >
                  Save order
                </Button>
              ) : null}
            </div>

            {pagesQuery.isPending ? (
              <AdminLoadingSkeleton rows={3} />
            ) : displayPages.length === 0 ? (
              <p className="text-sm text-muted-foreground">No pages yet.</p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {displayPages.map((page) => (
                  <li
                    key={page.id}
                    draggable={page.status === "ready"}
                    onDragStart={() => setDragOverId(page.id)}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={() => {
                      if (dragOverId) reorder(dragOverId, page.id);
                      setDragOverId(null);
                    }}
                    className={cn(
                      "rounded-lg border border-border bg-card p-3",
                      dragOverId === page.id && "ring-2 ring-accent/40",
                    )}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 font-meta text-xs text-muted-foreground">
                        {page.status === "ready" ? (
                          <GripVertical
                            className="h-4 w-4"
                            strokeWidth={1.5}
                            aria-hidden
                          />
                        ) : null}
                        Page {page.pageNumber}
                      </div>
                      <AdminStatusBadge
                        label={page.status}
                        tone={pageStatusTone(page.status)}
                      />
                    </div>
                    {page.status === "ready" ? (
                      <img
                        src={page.url}
                        alt=""
                        className="mb-2 aspect-[3/4] w-full rounded object-contain bg-surface"
                      />
                    ) : (
                      <div className="mb-2 flex aspect-[3/4] items-center justify-center rounded bg-surface text-xs text-muted-foreground">
                        {page.status}
                      </div>
                    )}
                    <p className="truncate text-sm font-medium">
                      {page.fileName}
                    </p>
                    <p className="font-meta text-xs text-muted-foreground">
                      {page.fileSizeBytes
                        ? formatFileSize(page.fileSizeBytes)
                        : "—"}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {page.status === "ready" ? (
                        <>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="min-h-11 px-2"
                            onClick={() => {
                              setReplacePageId(page.id);
                              replaceInputRef.current?.click();
                            }}
                          >
                            <Upload className="h-4 w-4" strokeWidth={1.5} />
                            Replace
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="min-h-11 px-2 text-destructive hover:text-destructive"
                            disabled={deleteMutation.isPending}
                            onClick={() => deleteMutation.mutate(page.id)}
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                            Delete
                          </Button>
                        </>
                      ) : ["pending", "uploaded", "failed"].includes(
                          page.status,
                        ) ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-11"
                          disabled={cancelMutation.isPending}
                          onClick={() => cancelMutation.mutate(page.id)}
                        >
                          Cancel upload
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
