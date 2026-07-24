import { useMemo, useState } from "react";
import { ImagePlus, Upload as UploadIcon, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";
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
import {
  ADMIN_FIXTURE_NOTICE,
  adminUploadJobs,
  initialAdminChapters,
  initialAdminManga,
} from "@/lib/admin/fixtures";
import type { UploadPhase } from "@/lib/admin/types";
import { signedUploadService } from "@/lib/admin/upload-service";
import { cn } from "@/lib/utils";

type PageFile = {
  id: string;
  fileName: string;
  sizeLabel: string;
  width?: number;
  height?: number;
  previewUrl: string;
};

const phases: UploadPhase[] = [
  "preparing",
  "requesting_signed_urls",
  "uploading_to_r2",
  "recording_metadata",
  "complete",
];

export function AdminUploadsPage() {
  const [coverName, setCoverName] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [mangaId, setMangaId] = useState(initialAdminManga[0]?.id ?? "");
  const [chapterId, setChapterId] = useState(
    initialAdminChapters.find((c) => c.mangaId === initialAdminManga[0]?.id)
      ?.id ?? "",
  );
  const [pages, setPages] = useState<PageFile[]>([]);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [phase, setPhase] = useState<UploadPhase>("idle");
  const [confirmOpen, setConfirmOpen] = useState(false);

  const chaptersForManga = useMemo(
    () => initialAdminChapters.filter((chapter) => chapter.mangaId === mangaId),
    [mangaId],
  );

  const duplicates = useMemo(() => {
    const counts = new Map<string, number>();
    for (const page of pages) {
      counts.set(page.fileName, (counts.get(page.fileName) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .filter(([, count]) => count > 1)
      .map(([name]) => name);
  }, [pages]);

  function onCoverChange(fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Cover must be an image file.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error("Cover must be under 8MB in this preview.");
      return;
    }
    setCoverName(file.name);
    setCoverPreview(URL.createObjectURL(file));
  }

  function onPagesChange(fileList: FileList | null) {
    if (!fileList) return;
    const next: PageFile[] = Array.from(fileList)
      .filter((file) => file.type.startsWith("image/"))
      .map((file, index) => ({
        id: `${file.name}-${index}-${Date.now()}`,
        fileName: file.name,
        sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`,
        previewUrl: URL.createObjectURL(file),
      }))
      .sort((a, b) =>
        a.fileName.localeCompare(b.fileName, undefined, { numeric: true }),
      );
    setPages(next);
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

  async function beginUpload() {
    setConfirmOpen(false);
    setPhase("preparing");
    try {
      for (const next of phases) {
        setPhase(next);
        if (next === "requesting_signed_urls") {
          await signedUploadService.createChapterPageUploadTargets({
            mangaId,
            chapterId,
            files: pages.map((page, index) => ({
              fileName: page.fileName,
              contentType: "image/jpeg",
              byteSize: 1024,
              pageNumber: index + 1,
            })),
          });
        }
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    } catch (error) {
      setPhase("failed");
      toast.error(
        error instanceof Error
          ? error.message
          : "Upload preview failed safely.",
      );
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Uploads"
        description="Prepare covers and chapter pages. Signed R2 uploads are not live yet."
      />
      <p className="font-meta text-xs text-muted-foreground">
        {ADMIN_FIXTURE_NOTICE}
      </p>

      <Tabs defaultValue="chapter">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="cover" className="min-h-11">
            Cover uploads
          </TabsTrigger>
          <TabsTrigger value="chapter" className="min-h-11">
            Chapter page uploads
          </TabsTrigger>
          <TabsTrigger value="history" className="min-h-11">
            Upload history
          </TabsTrigger>
        </TabsList>

        <TabsContent value="cover" className="mt-4 space-y-4">
          <div className="rounded-lg border border-dashed border-border bg-card p-6">
            <Label htmlFor="cover-file" className="sr-only">
              Cover image
            </Label>
            <input
              id="cover-file"
              type="file"
              accept="image/*"
              className="block w-full text-sm"
              onChange={(e) => onCoverChange(e.target.files)}
            />
            <p className="mt-3 text-sm text-muted-foreground">
              Drag and drop or choose a file. Keep natural aspect ratio — do not
              stretch. Cover normalization will arrive with backend processing.
            </p>
            {coverPreview ? (
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                <img
                  src={coverPreview}
                  alt="Cover preview"
                  className="h-48 w-auto max-w-full rounded-md border border-border object-contain bg-surface"
                />
                <div className="font-meta text-xs text-muted-foreground">
                  <p>{coverName}</p>
                  <p>Fit preview · aspect preserved</p>
                </div>
              </div>
            ) : (
              <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
                <ImagePlus className="h-4 w-4" strokeWidth={1.5} />
                No cover selected
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="chapter" className="mt-4 space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Manga</Label>
              <Select
                value={mangaId}
                onValueChange={(value) => {
                  setMangaId(value);
                  const first = initialAdminChapters.find(
                    (chapter) => chapter.mangaId === value,
                  );
                  setChapterId(first?.id ?? "");
                }}
              >
                <SelectTrigger className="min-h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {initialAdminManga.map((manga) => (
                    <SelectItem key={manga.id} value={manga.id}>
                      {manga.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Chapter</Label>
              <Select value={chapterId} onValueChange={setChapterId}>
                <SelectTrigger className="min-h-11">
                  <SelectValue placeholder="Select chapter" />
                </SelectTrigger>
                <SelectContent>
                  {chaptersForManga.map((chapter) => (
                    <SelectItem key={chapter.id} value={chapter.id}>
                      Ch. {chapter.number} — {chapter.title}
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
              accept="image/*"
              multiple
              className="min-h-11"
              onChange={(e) => onPagesChange(e.target.files)}
            />
            <p className="mt-3 text-sm text-muted-foreground">
              Multi-file select supported. Order starts from filenames; drag to
              reorder. Original resolution is preserved in this preview.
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
                    Page {index + 1}
                  </p>
                  <p className="truncate text-sm font-medium">
                    {page.fileName}
                  </p>
                  <p className="font-meta text-xs text-muted-foreground">
                    {page.sizeLabel}
                    {page.width && page.height
                      ? ` · ${page.width}×${page.height}`
                      : ""}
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
              <AdminStatusBadge label={phase.replaceAll("_", " ")} />
            </div>
            <Progress
              value={
                phase === "idle"
                  ? 0
                  : phase === "failed"
                    ? 18
                    : Math.max(
                        8,
                        ((phases.indexOf(phase) + 1) / phases.length) * 100,
                      )
              }
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              className="min-h-11"
              disabled={pages.length === 0 || duplicates.length > 0}
              onClick={() => setConfirmOpen(true)}
            >
              <UploadIcon className="h-4 w-4" strokeWidth={1.5} />
              Begin upload
            </Button>
            {phase === "failed" ? (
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
              <h2
                id="upload-confirm-title"
                className="font-display text-base font-semibold"
              >
                Confirm upload start
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                This preview will attempt the signed-upload interface and stop
                safely — binaries are not sent through TanStack Start and no R2
                credentials are used.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  type="button"
                  className="min-h-11"
                  onClick={() => {
                    void beginUpload();
                  }}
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
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {adminUploadJobs.map((job) => (
              <li
                key={job.id}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-medium">{job.label}</p>
                  <p className="font-meta text-xs text-muted-foreground">
                    {job.mangaTitle}
                    {job.chapterLabel ? ` · ${job.chapterLabel}` : ""} ·{" "}
                    {job.updatedAt}
                  </p>
                </div>
                <AdminStatusBadge
                  label={job.status.replaceAll("_", " ")}
                  tone={job.status === "failed" ? "danger" : "neutral"}
                />
              </li>
            ))}
          </ul>
        </TabsContent>
      </Tabs>
    </div>
  );
}
