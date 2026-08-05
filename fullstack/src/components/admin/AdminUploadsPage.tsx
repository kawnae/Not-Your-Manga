import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  AlertTriangle,
  ImagePlus,
  Trash2,
  Upload as UploadIcon,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { listAdminChapters } from "@/features/admin/chapters/chapter.functions";
import {
  adminCatalogueQueryKeys,
  adminChapterQueryKeys,
} from "@/features/admin/catalogue/catalogue.query-keys";
import { listAdminManga } from "@/features/admin/catalogue/catalogue.functions";
import { formatCleanupResultMessage } from "@/features/media/media.cleanup";
import {
  MAX_COVER_BYTES,
  MAX_PAGE_BYTES,
  MAX_PAGES_PER_BATCH,
} from "@/features/media/media.constants";
import {
  cancelMediaUpload,
  cleanupAbandonedUploads,
  createChapterPageUploadIntent,
  createCoverUploadIntent,
  finalizeChapterPageUploadBatch,
  finalizeCoverUpload,
  getMediaOverviewMetrics,
  listChapterPagesAdmin,
} from "@/features/media/media.functions";
import { mediaQueryKeys } from "@/features/media/media.query-keys";
import type { UploadStatus } from "@/features/media/media.types";
import { ADMIN_QUERY_STALE_TIME } from "@/lib/admin/query-options";
import {
  formatFileSize,
  naturalCompareFileName,
  newClientId,
  putFileToPresignedUrl,
  resolveFileMime,
  runConcurrentUploads,
} from "@/features/media/media.upload";
import { cn } from "@/lib/utils";

type PageQueueItem = {
  id: string;
  file: File;
  fileName: string;
  sizeLabel: string;
  previewUrl: string;
};

type UploadPhase =
  "idle" | "preparing" | "uploading" | "finalizing" | "complete" | "failed";

const MANGA_PAGE_SIZE = 50;

function uploadStatusTone(status: UploadStatus) {
  if (status === "ready") return "success" as const;
  if (status === "failed") return "danger" as const;
  return "neutral" as const;
}

function formatRelativeTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return formatDistanceToNow(date, { addSuffix: true });
}

export function AdminUploadsPage() {
  const queryClient = useQueryClient();
  const coverInputRef = useRef<HTMLInputElement>(null);

  const [mangaId, setMangaId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [pages, setPages] = useState<PageQueueItem[]>([]);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [coverPhase, setCoverPhase] = useState<UploadPhase>("idle");
  const [coverProgress, setCoverProgress] = useState(0);
  const [batchPhase, setBatchPhase] = useState<UploadPhase>("idle");
  const [batchProgress, setBatchProgress] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [cleanupPending, setCleanupPending] = useState(false);
  const [abortController, setAbortController] =
    useState<AbortController | null>(null);
  const [reservedIds, setReservedIds] = useState<
    Array<{ kind: "cover" | "page"; id: string }>
  >([]);

  const mangaFilters = useMemo(
    () => ({ page: 1, pageSize: MANGA_PAGE_SIZE, sort: "title" as const }),
    [],
  );

  const mangaQuery = useQuery({
    queryKey: adminCatalogueQueryKeys.mangaList(mangaFilters),
    staleTime: ADMIN_QUERY_STALE_TIME,
    queryFn: async () => {
      const result = await listAdminManga({ data: mangaFilters });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });

  const mangaOptions = mangaQuery.data?.items ?? [];

  const chapterFilters = useMemo(
    () => ({
      mangaId: mangaId || null,
      page: 1,
      pageSize: 100,
      sort: "updated_at" as const,
    }),
    [mangaId],
  );

  const chaptersQuery = useQuery({
    queryKey: adminChapterQueryKeys.list(chapterFilters),
    staleTime: ADMIN_QUERY_STALE_TIME,
    queryFn: async () => {
      const result = await listAdminChapters({ data: chapterFilters });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    enabled: Boolean(mangaId),
  });

  const chaptersForManga = chaptersQuery.data?.items ?? [];

  const existingPagesQuery = useQuery({
    queryKey: mediaQueryKeys.pages(chapterId),
    staleTime: ADMIN_QUERY_STALE_TIME,
    queryFn: async () => {
      const result = await listChapterPagesAdmin({ data: { chapterId } });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    enabled: Boolean(chapterId),
  });

  const overviewQuery = useQuery({
    queryKey: mediaQueryKeys.overview,
    staleTime: ADMIN_QUERY_STALE_TIME,
    queryFn: async () => {
      const result = await getMediaOverviewMetrics();
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });

  const duplicates = useMemo(() => {
    const counts = new Map<string, number>();
    for (const page of pages) {
      counts.set(page.fileName, (counts.get(page.fileName) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .filter(([, count]) => count > 1)
      .map(([name]) => name);
  }, [pages]);

  function invalidateMediaQueries() {
    void queryClient.invalidateQueries({ queryKey: mediaQueryKeys.all });
    void queryClient.invalidateQueries({
      queryKey: adminCatalogueQueryKeys.manga(),
    });
    void queryClient.invalidateQueries({ queryKey: adminChapterQueryKeys.all });
    void queryClient.invalidateQueries({
      queryKey: adminCatalogueQueryKeys.overview(),
    });
  }

  async function runAbandonedCleanup() {
    if (cleanupPending) return;
    setCleanupPending(true);
    try {
      const result = await cleanupAbandonedUploads({ data: {} });
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(formatCleanupResultMessage(result.data));
      setCleanupOpen(false);
      invalidateMediaQueries();
    } catch {
      toast.error("Could not clean up abandoned uploads. Try again.");
    } finally {
      setCleanupPending(false);
    }
  }

  function onMangaChange(value: string) {
    setMangaId(value);
    setChapterId("");
  }

  function onCoverChange(fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file) return;
    const mime = resolveFileMime(file);
    if (!mime) {
      toast.error("Cover must be JPEG, PNG, or WebP.");
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      toast.error("Cover must be under 8 MB.");
      return;
    }
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
    setCoverPhase("idle");
  }

  function onPagesChange(fileList: FileList | null) {
    if (!fileList) return;
    const next: PageQueueItem[] = Array.from(fileList)
      .filter((file) => resolveFileMime(file))
      .map((file) => ({
        id: newClientId(),
        file,
        fileName: file.name,
        sizeLabel: formatFileSize(file.size),
        previewUrl: URL.createObjectURL(file),
      }))
      .sort((a, b) => naturalCompareFileName(a.fileName, b.fileName));

    if (next.length === 0) {
      toast.error("Select JPEG, PNG, or WebP images.");
      return;
    }
    if (next.length > MAX_PAGES_PER_BATCH) {
      toast.error(`Select at most ${MAX_PAGES_PER_BATCH} pages per batch.`);
      return;
    }
    for (const item of next) {
      if (item.file.size > MAX_PAGE_BYTES) {
        toast.error(`${item.fileName} exceeds 12 MB.`);
        return;
      }
    }
    setPages(next);
    setBatchPhase("idle");
  }

  function reorder(fromId: string, toId: string) {
    setPages((prev) => {
      const fromIndex = prev.findIndex((page) => page.id === fromId);
      const toIndex = prev.findIndex((page) => page.id === toId);
      if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(fromIndex, 1);
      if (!moved) return prev;
      copy.splice(toIndex, 0, moved);
      return copy;
    });
  }

  async function cancelReserved() {
    for (const item of reservedIds) {
      try {
        await cancelMediaUpload({ data: { kind: item.kind, id: item.id } });
      } catch {
        /* best-effort */
      }
    }
    setReservedIds([]);
  }

  async function uploadCover() {
    if (!coverFile || !mangaId) return;
    const mime = resolveFileMime(coverFile);
    if (!mime) {
      toast.error("Unsupported cover format.");
      return;
    }

    setCoverPhase("preparing");
    setCoverProgress(10);
    let coverId: string | null = null;

    try {
      const intentResult = await createCoverUploadIntent({
        data: {
          mangaId,
          fileName: coverFile.name,
          contentType: mime,
          byteSize: coverFile.size,
          activateOnReady: true,
        },
      });
      if (!intentResult.ok) throw new Error(intentResult.error.message);

      coverId = intentResult.data.coverId;
      setReservedIds([{ kind: "cover", id: coverId }]);
      setCoverPhase("uploading");
      setCoverProgress(40);

      await putFileToPresignedUrl(coverFile, intentResult.data.upload);

      setCoverPhase("finalizing");
      setCoverProgress(80);

      const finalizeResult = await finalizeCoverUpload({
        data: { coverId: intentResult.data.coverId },
      });
      if (!finalizeResult.ok) throw new Error(finalizeResult.error.message);

      setCoverPhase("complete");
      setCoverProgress(100);
      setReservedIds([]);
      toast.success("Cover uploaded.");
      invalidateMediaQueries();
      if (coverPreview) URL.revokeObjectURL(coverPreview);
      setCoverFile(null);
      setCoverPreview(null);
      if (coverInputRef.current) coverInputRef.current.value = "";
    } catch (error) {
      setCoverPhase("failed");
      if (coverId) {
        try {
          await cancelMediaUpload({ data: { kind: "cover", id: coverId } });
        } catch {
          /* best-effort */
        }
      }
      setReservedIds([]);
      toast.error(
        error instanceof Error ? error.message : "Cover upload failed.",
      );
    }
  }

  async function beginBatchUpload() {
    if (!chapterId || pages.length === 0 || duplicates.length > 0) return;
    setConfirmOpen(false);

    const readyExisting = (existingPagesQuery.data ?? []).filter(
      (page) => page.status === "ready",
    );
    const startPageNumber =
      readyExisting.length > 0
        ? Math.max(...readyExisting.map((page) => page.pageNumber)) + 1
        : 1;

    const controller = new AbortController();
    setAbortController(controller);
    setBatchPhase("preparing");
    setBatchProgress(5);
    const pageIds: string[] = [];

    try {
      const intentResult = await createChapterPageUploadIntent({
        data: {
          chapterId,
          files: pages.map((page, index) => {
            const mime = resolveFileMime(page.file)!;
            return {
              clientId: page.id,
              fileName: page.fileName,
              contentType: mime,
              byteSize: page.file.size,
              pageNumber: startPageNumber + index,
            };
          }),
        },
      });
      if (!intentResult.ok) throw new Error(intentResult.error.message);

      for (const item of intentResult.data.items) {
        pageIds.push(item.pageId);
      }
      setReservedIds(pageIds.map((id) => ({ kind: "page" as const, id })));

      setBatchPhase("uploading");
      const uploadPairs = intentResult.data.items.map((item, index) => {
        const page = pages[index];
        if (!page) throw new Error("Upload batch mismatch.");
        return { file: page.file, upload: item.upload };
      });

      const failedIndices = await runConcurrentUploads(uploadPairs, {
        signal: controller.signal,
        onProgress: (completed, total) => {
          setBatchProgress(10 + Math.round((completed / total) * 70));
        },
      });

      if (failedIndices.length > 0) {
        throw new Error(`${failedIndices.length} page(s) failed to upload.`);
      }

      setBatchPhase("finalizing");
      setBatchProgress(85);

      const finalizeResult = await finalizeChapterPageUploadBatch({
        data: { chapterId, pageIds },
      });
      if (!finalizeResult.ok) throw new Error(finalizeResult.error.message);

      if (finalizeResult.data.failedPageIds.length > 0) {
        throw new Error(
          `${finalizeResult.data.failedPageIds.length} page(s) failed finalization.`,
        );
      }

      setBatchPhase("complete");
      setBatchProgress(100);
      setReservedIds([]);
      toast.success(`${pages.length} page(s) uploaded.`);
      invalidateMediaQueries();
      for (const page of pages) URL.revokeObjectURL(page.previewUrl);
      setPages([]);
    } catch (error) {
      if (controller.signal.aborted) {
        toast.message("Upload cancelled.");
      } else {
        toast.error(error instanceof Error ? error.message : "Upload failed.");
      }
      setBatchPhase("failed");
      await cancelReserved();
    } finally {
      setAbortController(null);
    }
  }

  async function cancelInProgress() {
    abortController?.abort();
    await cancelReserved();
    setBatchPhase("idle");
    setBatchProgress(0);
  }

  const selectedMangaTitle =
    mangaOptions.find((manga) => manga.id === mangaId)?.title ?? "";

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Uploads"
        description="Upload covers and chapter pages to R2-backed media storage."
        actions={
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={cleanupPending}
            onClick={() => setCleanupOpen(true)}
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden />
            Clean up abandoned uploads
          </Button>
        }
      />

      <AlertDialog
        open={cleanupOpen}
        onOpenChange={(open) => {
          if (cleanupPending) return;
          setCleanupOpen(open);
        }}
      >
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-semibold">
              Clean up abandoned uploads?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Only expired unfinished uploads (pending, uploaded, or failed)
              will be removed. Ready media, active covers, and valid chapter
              pages are never deleted. Staging objects are removed when
              possible; matching stale metadata is cleared safely.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cleanupPending} className="min-h-11">
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              className="min-h-11"
              disabled={cleanupPending}
              onClick={() => void runAbandonedCleanup()}
            >
              {cleanupPending ? "Cleaning…" : "Clean up abandoned uploads"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Tabs defaultValue="chapter">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="cover" className="min-h-11">
            Cover uploads
          </TabsTrigger>
          <TabsTrigger value="chapter" className="min-h-11">
            Chapter page uploads
          </TabsTrigger>
          <TabsTrigger value="history" className="min-h-11">
            Recent uploads
          </TabsTrigger>
        </TabsList>

        <TabsContent value="cover" className="mt-4 space-y-4">
          <div className="space-y-2">
            <Label>Manga</Label>
            <Select
              value={mangaId}
              onValueChange={(value) => {
                setMangaId(value);
                setChapterId("");
              }}
            >
              <SelectTrigger className="min-h-11">
                <SelectValue placeholder="Select manga" />
              </SelectTrigger>
              <SelectContent>
                {mangaOptions.map((manga) => (
                  <SelectItem key={manga.id} value={manga.id}>
                    {manga.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-lg border border-dashed border-border bg-card p-6">
            <Label htmlFor="cover-file" className="sr-only">
              Cover image
            </Label>
            <input
              ref={coverInputRef}
              id="cover-file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="block w-full text-sm"
              disabled={
                coverPhase === "uploading" || coverPhase === "finalizing"
              }
              onChange={(e) => onCoverChange(e.target.files)}
            />
            <p className="mt-3 text-sm text-muted-foreground">
              JPEG, PNG, or WebP up to 8 MB. Aspect ratio should be close to
              2:3.
            </p>
            {coverPreview ? (
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                <img
                  src={coverPreview}
                  alt="Cover preview"
                  className="h-48 w-auto max-w-full rounded-md border border-border object-contain bg-surface"
                />
                <div className="font-meta text-xs text-muted-foreground">
                  <p>{coverFile?.name}</p>
                  <p>{coverFile ? formatFileSize(coverFile.size) : ""}</p>
                </div>
              </div>
            ) : (
              <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
                <ImagePlus className="h-4 w-4" strokeWidth={1.5} />
                No cover selected
              </div>
            )}
          </div>

          {coverPhase !== "idle" ? (
            <div className="space-y-2" aria-live="polite">
              <div className="flex items-center justify-between gap-3">
                <p className="font-meta text-xs uppercase tracking-wider text-muted-foreground">
                  Upload progress
                </p>
                <AdminStatusBadge label={coverPhase.replaceAll("_", " ")} />
              </div>
              <Progress value={coverProgress} />
            </div>
          ) : null}

          <Button
            type="button"
            className="min-h-11"
            disabled={
              !mangaId ||
              !coverFile ||
              coverPhase === "uploading" ||
              coverPhase === "finalizing"
            }
            onClick={() => void uploadCover()}
          >
            <UploadIcon className="h-4 w-4" strokeWidth={1.5} />
            Upload cover
            {selectedMangaTitle ? ` for ${selectedMangaTitle}` : ""}
          </Button>
        </TabsContent>

        <TabsContent value="chapter" className="mt-4 space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Manga</Label>
              <Select value={mangaId} onValueChange={onMangaChange}>
                <SelectTrigger className="min-h-11">
                  <SelectValue placeholder="Select manga" />
                </SelectTrigger>
                <SelectContent>
                  {mangaOptions.map((manga) => (
                    <SelectItem key={manga.id} value={manga.id}>
                      {manga.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Chapter</Label>
              <Select
                value={chapterId}
                onValueChange={setChapterId}
                disabled={!mangaId}
              >
                <SelectTrigger className="min-h-11">
                  <SelectValue placeholder="Select chapter" />
                </SelectTrigger>
                <SelectContent>
                  {chaptersForManga.map((chapter) => (
                    <SelectItem key={chapter.id} value={chapter.id}>
                      Ch. {chapter.chapterNumber}
                      {chapter.title ? ` — ${chapter.title}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="rounded-lg border border-dashed border-border bg-card p-6">
            <Label htmlFor="pages-file" className="sr-only">
              Chapter pages
            </Label>
            <Input
              id="pages-file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="min-h-11"
              disabled={
                !chapterId ||
                batchPhase === "uploading" ||
                batchPhase === "finalizing"
              }
              onChange={(e) => onPagesChange(e.target.files)}
            />
            <p className="mt-3 text-sm text-muted-foreground">
              Multi-file select supported. Order starts from filenames; drag to
              reorder before uploading.
            </p>
          </div>

          {duplicates.length > 0 ? (
            <div
              role="status"
              className="flex items-start gap-2 rounded-md border border-border bg-surface px-3 py-2 text-sm"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 text-destructive"
                strokeWidth={1.5}
              />
              <p>
                Duplicate filenames detected: {duplicates.join(", ")}. Resolve
                before uploading.
              </p>
            </div>
          ) : null}

          {pages.length > 0 ? (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {pages.map((page, index) => (
                <li
                  key={page.id}
                  draggable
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
                  <img
                    src={page.previewUrl}
                    alt=""
                    className="mb-3 aspect-[3/4] w-full rounded object-contain bg-surface"
                  />
                  <p className="font-meta text-xs text-muted-foreground">
                    Queue position {index + 1}
                  </p>
                  <p className="truncate text-sm font-medium">
                    {page.fileName}
                  </p>
                  <p className="font-meta text-xs text-muted-foreground">
                    {page.sizeLabel}
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    className="mt-2 min-h-11 px-0"
                    onClick={() =>
                      setPages((prev) =>
                        prev.filter((item) => item.id !== page.id),
                      )
                    }
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="space-y-2" aria-live="polite" aria-atomic="true">
            <div className="flex items-center justify-between gap-3">
              <p className="font-meta text-xs uppercase tracking-wider text-muted-foreground">
                Upload progress
              </p>
              <AdminStatusBadge label={batchPhase.replaceAll("_", " ")} />
            </div>
            <Progress
              value={
                batchPhase === "idle"
                  ? 0
                  : batchPhase === "failed"
                    ? Math.max(batchProgress, 12)
                    : batchProgress
              }
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              className="min-h-11"
              disabled={
                !chapterId ||
                pages.length === 0 ||
                duplicates.length > 0 ||
                batchPhase === "uploading" ||
                batchPhase === "finalizing"
              }
              onClick={() => setConfirmOpen(true)}
            >
              <UploadIcon className="h-4 w-4" strokeWidth={1.5} />
              Begin upload
            </Button>
            {batchPhase === "uploading" || batchPhase === "finalizing" ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => void cancelInProgress()}
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
                Cancel
              </Button>
            ) : null}
            {batchPhase === "failed" ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => setConfirmOpen(true)}
              >
                Retry
              </Button>
            ) : null}
          </div>

          {confirmOpen ? (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="upload-confirm-title"
              className="rounded-lg border border-border bg-card p-4 shadow-soft"
            >
              <h2 id="upload-confirm-title" className="text-base font-semibold">
                Confirm upload
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Upload {pages.length} page{pages.length === 1 ? "" : "s"} to the
                selected chapter. Files upload directly to R2, then finalize on
                the server.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  type="button"
                  className="min-h-11"
                  onClick={() => void beginBatchUpload()}
                >
                  Confirm
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => setConfirmOpen(false)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          {overviewQuery.isPending ? (
            <p className="text-sm text-muted-foreground">Loading uploads…</p>
          ) : overviewQuery.isError ? (
            <p className="text-sm text-destructive">
              Could not load recent uploads.
            </p>
          ) : overviewQuery.data.recentUploads.length === 0 ? (
            <p className="text-sm text-muted-foreground">No uploads yet.</p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {overviewQuery.data.recentUploads.map((job) => (
                <li
                  key={`${job.kind}-${job.id}`}
                  className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-medium">{job.label}</p>
                    <p className="font-meta text-xs text-muted-foreground">
                      {job.kind === "cover" ? "Cover" : "Page"} ·{" "}
                      {formatRelativeTime(job.createdAt)}
                    </p>
                  </div>
                  <AdminStatusBadge
                    label={job.status.replaceAll("_", " ")}
                    tone={uploadStatusTone(job.status)}
                  />
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
