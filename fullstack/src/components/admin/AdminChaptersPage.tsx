import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Plus, Search, Files } from "lucide-react";
import { toast } from "sonner";

import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ADMIN_FIXTURE_NOTICE,
  initialAdminChapters,
  initialAdminManga,
} from "@/lib/admin/fixtures";
import type { AdminChapter, ChapterPublishStatus } from "@/lib/admin/types";

export function AdminChaptersPage() {
  const [items, setItems] = useState(initialAdminChapters);
  const [mangaId, setMangaId] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({
    mangaId: initialAdminManga[0]?.id ?? "",
    number: "",
    title: "",
    volume: "",
  });

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (mangaId !== "all" && item.mangaId !== mangaId) return false;
      if (status !== "all" && item.status !== status) return false;
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        String(item.number).includes(q) ||
        item.mangaTitle.toLowerCase().includes(q)
      );
    });
  }, [items, mangaId, status, query]);

  function togglePublish(chapter: AdminChapter) {
    const next: ChapterPublishStatus =
      chapter.status === "published" ? "draft" : "published";
    setItems((prev) =>
      prev.map((item) =>
        item.id === chapter.id
          ? {
              ...item,
              status: next,
              publishDate:
                next === "published"
                  ? new Date().toISOString().slice(0, 10)
                  : null,
            }
          : item,
      ),
    );
    toast.success(
      next === "published"
        ? "Chapter marked published (preview)."
        : "Chapter unpublished (preview).",
    );
  }

  function saveDraft() {
    if (!form.mangaId || !form.number || !form.title.trim()) {
      toast.error("Select a manga and enter chapter number and title.");
      return;
    }
    const manga = initialAdminManga.find((item) => item.id === form.mangaId);
    if (!manga) return;

    const created: AdminChapter = {
      id: `c-${Date.now()}`,
      mangaId: manga.id,
      mangaTitle: manga.title,
      number: Number(form.number),
      title: form.title.trim(),
      volume: form.volume.trim() || null,
      publishDate: null,
      status: "draft",
      pageCount: 0,
      uploadStatus: "idle",
    };
    setItems((prev) => [created, ...prev]);
    setStep(4);
    toast.success("Draft saved in preview state.");
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Chapters"
        description="Create drafts, manage metadata, and prepare page uploads."
        actions={
          <Button
            type="button"
            className="min-h-11"
            onClick={() => {
              setStep(1);
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            Create chapter
          </Button>
        }
      />
      <p className="font-meta text-xs text-muted-foreground">
        {ADMIN_FIXTURE_NOTICE}
      </p>

      <div className="grid gap-3 md:grid-cols-3">
        <Select value={mangaId} onValueChange={setMangaId}>
          <SelectTrigger className="min-h-11" aria-label="Filter by manga">
            <SelectValue placeholder="Manga" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All manga</SelectItem>
            {initialAdminManga.map((manga) => (
              <SelectItem key={manga.id} value={manga.id}>
                {manga.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            strokeWidth={1.5}
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chapters…"
            className="min-h-11 pl-9"
            aria-label="Search chapters"
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="min-h-11" aria-label="Publication status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="published">Published</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <AdminEmptyState
          icon={Files}
          title="No chapters found"
          description="Create a draft chapter to begin the upload flow."
          actionLabel="Create chapter"
          onAction={() => {
            setStep(1);
            setCreateOpen(true);
          }}
        />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="border-b border-border bg-surface font-meta text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Manga</th>
                  <th className="px-4 py-3 font-medium">Chapter</th>
                  <th className="px-4 py-3 font-medium">Volume</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Pages</th>
                  <th className="px-4 py-3 font-medium">Upload</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((chapter) => (
                  <tr key={chapter.id} className="bg-card">
                    <td className="px-4 py-3">{chapter.mangaTitle}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium">
                        Ch. {chapter.number} — {chapter.title}
                      </p>
                      <p className="font-meta text-xs text-muted-foreground">
                        {chapter.publishDate ?? "No publish date"}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-meta">
                      {chapter.volume ?? "—"}
                    </td>
                    <td className="px-4 py-3">
                      <AdminStatusBadge label={chapter.status} />
                    </td>
                    <td className="px-4 py-3 font-meta tabular-nums">
                      {chapter.pageCount}
                    </td>
                    <td className="px-4 py-3">
                      <AdminStatusBadge
                        label={chapter.uploadStatus.replaceAll("_", " ")}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="min-h-11"
                          onClick={() => togglePublish(chapter)}
                        >
                          {chapter.status === "published"
                            ? "Unpublish"
                            : "Publish"}
                        </Button>
                        <Button
                          asChild
                          size="sm"
                          variant="ghost"
                          className="min-h-11"
                        >
                          <Link to="/admin/uploads">Manage pages</Link>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {filtered.map((chapter) => (
              <li
                key={chapter.id}
                className="space-y-3 rounded-lg border border-border bg-card p-4"
              >
                <div>
                  <p className="font-medium text-foreground">
                    Ch. {chapter.number} — {chapter.title}
                  </p>
                  <p className="font-meta text-xs text-muted-foreground">
                    {chapter.mangaTitle}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <AdminStatusBadge label={chapter.status} />
                  <AdminStatusBadge
                    label={chapter.uploadStatus.replaceAll("_", " ")}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    onClick={() => togglePublish(chapter)}
                  >
                    {chapter.status === "published" ? "Unpublish" : "Publish"}
                  </Button>
                  <Button asChild variant="ghost" className="min-h-11">
                    <Link to="/admin/uploads">Manage pages</Link>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display">Create chapter</DialogTitle>
            <DialogDescription>
              Step {Math.min(step, 3)} of 3 — then continue to page upload.
            </DialogDescription>
          </DialogHeader>

          {step === 1 ? (
            <div className="space-y-2">
              <Label htmlFor="chapter-manga">1. Select manga</Label>
              <Select
                value={form.mangaId}
                onValueChange={(value) =>
                  setForm((prev) => ({ ...prev, mangaId: value }))
                }
              >
                <SelectTrigger id="chapter-manga" className="min-h-11">
                  <SelectValue placeholder="Choose manga" />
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
          ) : null}

          {step === 2 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="chapter-number">Chapter number</Label>
                <Input
                  id="chapter-number"
                  type="number"
                  className="min-h-11"
                  value={form.number}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, number: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="chapter-volume">Volume (optional)</Label>
                <Input
                  id="chapter-volume"
                  className="min-h-11"
                  value={form.volume}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, volume: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="chapter-title">Chapter title</Label>
                <Input
                  id="chapter-title"
                  className="min-h-11"
                  value={form.title}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, title: e.target.value }))
                  }
                />
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="rounded-md border border-border bg-surface p-4 text-sm">
              <p className="font-medium">Ready to save draft</p>
              <p className="mt-1 text-muted-foreground">
                Metadata will stay local until Task 5 connects storage and
                authorization.
              </p>
            </div>
          ) : null}

          {step >= 4 ? (
            <div className="space-y-3 text-sm">
              <p className="font-medium text-foreground">Draft saved</p>
              <p className="text-muted-foreground">
                Continue to uploads to attach pages. Signed R2 URLs are not
                generated in this preview.
              </p>
            </div>
          ) : null}

          <DialogFooter className="gap-2">
            {step < 4 ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() =>
                    step === 1 ? setCreateOpen(false) : setStep((s) => s - 1)
                  }
                >
                  {step === 1 ? "Cancel" : "Back"}
                </Button>
                {step < 3 ? (
                  <Button
                    type="button"
                    className="min-h-11"
                    onClick={() => setStep((s) => s + 1)}
                  >
                    Continue
                  </Button>
                ) : (
                  <Button
                    type="button"
                    className="min-h-11"
                    onClick={saveDraft}
                  >
                    Save draft
                  </Button>
                )}
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => setCreateOpen(false)}
                >
                  Close
                </Button>
                <Button asChild className="min-h-11">
                  <Link
                    to="/admin/uploads"
                    onClick={() => setCreateOpen(false)}
                  >
                    Continue to page upload
                  </Link>
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
