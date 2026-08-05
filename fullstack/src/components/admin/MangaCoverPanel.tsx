import { useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";

import { AdminLoadingSkeleton } from "@/components/admin/AdminLoadingSkeleton";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { adminCatalogueQueryKeys } from "@/features/admin/catalogue/catalogue.query-keys";
import { MAX_COVER_BYTES } from "@/features/media/media.constants";
import {
  activateCover,
  cancelMediaUpload,
  createCoverUploadIntent,
  deleteCover,
  finalizeCoverUpload,
  listMangaCoversAdmin,
} from "@/features/media/media.functions";
import { mediaQueryKeys } from "@/features/media/media.query-keys";
import type { MediaCoverView } from "@/features/media/media.types";
import {
  formatFileSize,
  putFileToPresignedUrl,
  resolveFileMime,
} from "@/features/media/media.upload";
import { ADMIN_QUERY_STALE_TIME } from "@/lib/admin/query-options";
import { cn } from "@/lib/utils";

type UploadPhase = "idle" | "uploading" | "finalizing" | "failed";

type MangaCoverPanelProps = {
  mangaId: string;
  mangaTitle: string;
  /** When false, cover APIs are not fetched (e.g. create-manga flow). */
  enabled?: boolean;
  className?: string;
};

function coverStatusTone(status: MediaCoverView["status"]) {
  if (status === "ready") return "success" as const;
  if (status === "failed") return "danger" as const;
  if (status === "pending" || status === "uploaded") return "warning" as const;
  return "neutral" as const;
}

function friendlyStatus(cover: MediaCoverView): string {
  if (cover.isActive && cover.status === "ready") return "Active · Ready";
  if (cover.status === "ready") return "Ready";
  if (cover.status === "failed") return "Failed";
  if (cover.status === "pending" || cover.status === "uploaded") {
    return "Uploading";
  }
  return cover.status;
}

function coverMetaLabel(cover: MediaCoverView): string {
  const parts: string[] = [];
  if (cover.width && cover.height) {
    parts.push(`${cover.width}×${cover.height}`);
  }
  if (cover.fileSizeBytes != null) {
    parts.push(formatFileSize(cover.fileSizeBytes));
  }
  return parts.join(" · ") || "Dimensions unavailable";
}

export function MangaCoverPanel({
  mangaId,
  mangaTitle,
  enabled = true,
  className,
}: MangaCoverPanelProps) {
  const queryClient = useQueryClient();
  const fileInputId = useId();
  const liveRegionId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<UploadPhase>("idle");
  const [progress, setProgress] = useState(0);
  const [liveMessage, setLiveMessage] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MediaCoverView | null>(null);
  const [inFlightCoverId, setInFlightCoverId] = useState<string | null>(null);

  const coversQuery = useQuery({
    queryKey: mediaQueryKeys.covers(mangaId),
    staleTime: ADMIN_QUERY_STALE_TIME,
    queryFn: async () => {
      const result = await listMangaCoversAdmin({ data: { mangaId } });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    enabled: enabled && Boolean(mangaId),
  });

  function invalidate() {
    void queryClient.invalidateQueries({
      queryKey: mediaQueryKeys.covers(mangaId),
    });
    void queryClient.invalidateQueries({
      queryKey: adminCatalogueQueryKeys.manga(),
    });
    void queryClient.invalidateQueries({ queryKey: mediaQueryKeys.overview });
  }

  const activateMutation = useMutation({
    mutationFn: async (coverId: string) => {
      const result = await activateCover({ data: { coverId } });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      toast.success("Cover activated.");
      setLiveMessage("Cover activated.");
      invalidate();
    },
    onError: (error) => {
      const message =
        error instanceof Error ? error.message : "Could not activate cover.";
      toast.error(message);
      setLiveMessage(message);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async (coverId: string) => {
      const result = await cancelMediaUpload({
        data: { kind: "cover", id: coverId },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      toast.success("Upload cancelled.");
      setLiveMessage("Upload cancelled.");
      invalidate();
    },
    onError: (error) => {
      const message =
        error instanceof Error ? error.message : "Could not cancel upload.";
      toast.error(message);
      setLiveMessage(message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (coverId: string) => {
      const result = await deleteCover({ data: { coverId } });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      toast.success("Cover deleted.");
      setLiveMessage("Cover deleted.");
      setDeleteTarget(null);
      invalidate();
    },
    onError: (error) => {
      const message =
        error instanceof Error ? error.message : "Could not delete cover.";
      toast.error(message);
      setLiveMessage(message);
    },
  });

  function clearSelection() {
    setSelectedFile(null);
    setPhase("idle");
    setProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function acceptFile(file: File | undefined | null) {
    if (
      !file ||
      phase === "uploading" ||
      phase === "finalizing" ||
      activateMutation.isPending ||
      deleteMutation.isPending
    ) {
      return;
    }
    const mime = resolveFileMime(file);
    if (!mime) {
      const message = "Use JPEG, PNG, or WebP for covers.";
      toast.error(message);
      setLiveMessage(message);
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      const message = "Cover must be under 8 MB.";
      toast.error(message);
      setLiveMessage(message);
      return;
    }
    setSelectedFile(file);
    setProgress(0);
    void startUpload(file);
  }

  async function startUpload(file: File) {
    const mime = resolveFileMime(file);
    if (!mime) return;

    setSelectedFile(file);
    setPhase("uploading");
    setProgress(8);
    setLiveMessage("Uploading cover…");
    let coverId: string | null = null;

    try {
      const intentResult = await createCoverUploadIntent({
        data: {
          mangaId,
          fileName: file.name,
          contentType: mime,
          byteSize: file.size,
          activateOnReady: true,
        },
      });
      if (!intentResult.ok) throw new Error(intentResult.error.message);

      coverId = intentResult.data.coverId;
      setInFlightCoverId(coverId);
      setProgress(25);

      await putFileToPresignedUrl(file, intentResult.data.upload);
      setProgress(70);
      setPhase("finalizing");
      setLiveMessage("Verifying cover…");

      const finalizeResult = await finalizeCoverUpload({
        data: { coverId },
      });
      if (!finalizeResult.ok) throw new Error(finalizeResult.error.message);

      setProgress(100);
      setLiveMessage("Cover uploaded and activated.");
      toast.success("Cover uploaded and activated.");
      clearSelection();
      setInFlightCoverId(null);
      invalidate();
    } catch (error) {
      if (coverId) {
        try {
          await cancelMediaUpload({ data: { kind: "cover", id: coverId } });
        } catch {
          /* best-effort */
        }
      }
      const message =
        error instanceof Error ? error.message : "Cover upload failed.";
      setPhase("failed");
      setProgress(0);
      setInFlightCoverId(null);
      setLiveMessage(message);
      toast.error(message);
    }
  }

  async function cancelInFlight() {
    if (inFlightCoverId) {
      try {
        await cancelMediaUpload({
          data: { kind: "cover", id: inFlightCoverId },
        });
      } catch {
        /* best-effort */
      }
      setInFlightCoverId(null);
      invalidate();
    }
    clearSelection();
    setLiveMessage("Upload cancelled.");
  }

  const covers = coversQuery.data ?? [];
  const activeCover = covers.find((cover) => cover.isActive) ?? null;
  const busy =
    phase === "uploading" ||
    phase === "finalizing" ||
    activateMutation.isPending ||
    deleteMutation.isPending;

  return (
    <div className={cn("space-y-8", className)}>
      <div id={liveRegionId} className="sr-only" aria-live="polite">
        {liveMessage}
      </div>

      {!enabled ? (
        <p className="rounded-md border border-dashed border-border bg-surface/40 px-4 py-6 text-sm text-muted-foreground">
          Save the manga first, then upload a cover from this tab.
        </p>
      ) : null}

      {enabled ? (
        <>
          <section className="space-y-3" aria-labelledby="cover-image-heading">
            <h3
              id="cover-image-heading"
              className="text-base font-medium text-foreground"
            >
              Cover image
            </h3>

            {coversQuery.isPending ? (
              <AdminLoadingSkeleton rows={2} />
            ) : (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-stretch">
                  <div className="mx-auto flex w-full max-w-[10rem] shrink-0 flex-col gap-2 sm:mx-0 sm:w-40">
                    {activeCover ? (
                      <img
                        src={activeCover.url}
                        alt={`Active cover for ${mangaTitle}`}
                        className="box-border aspect-[2/3] w-full rounded-md border border-border object-cover bg-surface"
                      />
                    ) : (
                      <div
                        className="box-border grid aspect-[2/3] w-full place-items-center rounded-md border border-border bg-surface/40"
                        aria-hidden
                      >
                        <span className="font-meta text-xs uppercase tracking-wider text-muted-foreground">
                          Preview
                        </span>
                      </div>
                    )}
                    {activeCover ? (
                      <div className="space-y-1.5 text-center sm:text-left">
                        <div className="flex flex-wrap justify-center gap-1.5 sm:justify-start">
                          <AdminStatusBadge label="Active" tone="success" />
                          <AdminStatusBadge
                            label="Ready"
                            tone={coverStatusTone(activeCover.status)}
                          />
                        </div>
                        <p className="truncate font-meta text-xs text-muted-foreground">
                          {coverMetaLabel(activeCover)}
                        </p>
                      </div>
                    ) : null}
                  </div>

                  <div
                    onDragEnter={(event) => {
                      event.preventDefault();
                      if (!busy) setDragActive(true);
                    }}
                    onDragOver={(event) => {
                      event.preventDefault();
                      if (!busy) setDragActive(true);
                    }}
                    onDragLeave={(event) => {
                      event.preventDefault();
                      setDragActive(false);
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      setDragActive(false);
                      if (busy) return;
                      acceptFile(event.dataTransfer.files?.[0]);
                    }}
                    className={cn(
                      "flex min-h-40 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-surface/30 px-4 py-6 text-center transition",
                      dragActive && "border-accent bg-accent/5",
                      busy && "opacity-60",
                    )}
                  >
                    <Upload
                      className="h-6 w-6 text-muted-foreground"
                      strokeWidth={1.5}
                      aria-hidden
                    />
                    <div className="space-y-1">
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-11"
                        disabled={busy}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        {activeCover ? "Replace cover" : "Choose an image"}
                      </Button>
                      <p className="text-sm text-muted-foreground">
                        or drag and drop
                      </p>
                    </div>
                    <p className="font-meta text-xs text-muted-foreground">
                      JPEG, PNG or WebP. Maximum 8 MB. Recommended 2:3 ratio.
                    </p>
                  </div>

                  <input
                    ref={fileInputRef}
                    id={fileInputId}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    disabled={busy}
                    onChange={(event) => {
                      acceptFile(event.target.files?.[0]);
                    }}
                  />
                  <label htmlFor={fileInputId} className="sr-only">
                    Cover image file
                  </label>
                </div>

                {selectedFile ? (
                  <div className="w-full space-y-3 rounded-lg border border-border bg-card p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {selectedFile.name}
                        </p>
                        <p className="font-meta text-xs text-muted-foreground">
                          {formatFileSize(selectedFile.size)}
                          {phase === "uploading" ? " · Uploading" : null}
                          {phase === "finalizing" ? " · Verifying" : null}
                          {phase === "failed" ? " · Failed" : null}
                        </p>
                      </div>
                      {phase === "failed" ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="min-h-11 min-w-11 shrink-0"
                          aria-label="Clear selected file"
                          onClick={clearSelection}
                        >
                          <X
                            className="h-4 w-4"
                            strokeWidth={1.5}
                            aria-hidden
                          />
                        </Button>
                      ) : null}
                    </div>

                    {phase === "uploading" || phase === "finalizing" ? (
                      <div className="space-y-2">
                        <Progress
                          value={progress}
                          className="w-full"
                          aria-label={
                            phase === "finalizing"
                              ? "Cover verification progress"
                              : "Cover upload progress"
                          }
                        />
                        <p className="flex items-center gap-2 font-meta text-xs text-muted-foreground">
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            strokeWidth={1.75}
                            aria-hidden
                          />
                          {phase === "finalizing"
                            ? "Verifying image…"
                            : "Uploading to storage…"}
                        </p>
                      </div>
                    ) : null}

                    <div className="flex flex-col gap-2 sm:flex-row">
                      {phase === "failed" ? (
                        <Button
                          type="button"
                          className="min-h-11"
                          onClick={() => void startUpload(selectedFile)}
                        >
                          Retry upload
                        </Button>
                      ) : null}
                      {phase === "uploading" || phase === "finalizing" ? (
                        <Button
                          type="button"
                          variant="outline"
                          className="min-h-11"
                          onClick={() => void cancelInFlight()}
                        >
                          Cancel upload
                        </Button>
                      ) : null}
                      {phase === "failed" ? (
                        <Button
                          type="button"
                          variant="outline"
                          className="min-h-11"
                          onClick={clearSelection}
                        >
                          Dismiss
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </section>

          <section
            className="space-y-3"
            aria-labelledby="cover-history-heading"
          >
            <h3
              id="cover-history-heading"
              className="text-base font-medium text-foreground"
            >
              Cover history
            </h3>

            {coversQuery.isPending ? (
              <AdminLoadingSkeleton rows={2} />
            ) : coversQuery.isError ? (
              <p className="text-sm text-destructive" role="alert">
                Could not load covers. Please try again.
              </p>
            ) : covers.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No covers uploaded yet.
              </p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {covers.map((cover) => (
                  <li
                    key={cover.id}
                    className="flex gap-3 rounded-lg border border-border bg-card p-3"
                  >
                    {cover.status === "ready" ? (
                      <img
                        src={cover.url}
                        alt=""
                        className="aspect-[2/3] w-16 shrink-0 rounded object-cover bg-surface"
                      />
                    ) : (
                      <div
                        className="grid aspect-[2/3] w-16 shrink-0 place-items-center rounded bg-surface text-muted-foreground"
                        aria-hidden
                      >
                        <ImagePlus className="h-4 w-4" strokeWidth={1.5} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="space-y-1">
                        <p className="truncate text-sm font-medium text-foreground">
                          {cover.fileName}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          <AdminStatusBadge
                            label={friendlyStatus(cover)}
                            tone={coverStatusTone(cover.status)}
                          />
                        </div>
                        <p className="font-meta text-[11px] text-muted-foreground">
                          {coverMetaLabel(cover)}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {cover.status === "ready" && !cover.isActive ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="min-h-11"
                            disabled={busy}
                            onClick={() => activateMutation.mutate(cover.id)}
                          >
                            Activate
                          </Button>
                        ) : null}
                        {["pending", "uploaded", "failed"].includes(
                          cover.status,
                        ) ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="min-h-11"
                            disabled={cancelMutation.isPending}
                            onClick={() => cancelMutation.mutate(cover.id)}
                          >
                            Cancel
                          </Button>
                        ) : null}
                        {!cover.isActive && cover.status === "ready" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="min-h-11 text-destructive hover:text-destructive"
                            disabled={busy}
                            onClick={() => setDeleteTarget(cover)}
                          >
                            <Trash2
                              className="mr-1.5 h-4 w-4"
                              strokeWidth={1.5}
                              aria-hidden
                            />
                            Delete
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this cover?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the inactive cover
              {deleteTarget ? ` “${deleteTarget.fileName}”` : ""}. This cannot
              be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteMutation.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (deleteTarget) {
                  deleteMutation.mutate(deleteTarget.id);
                }
              }}
            >
              {deleteMutation.isPending ? "Deleting…" : "Delete cover"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
