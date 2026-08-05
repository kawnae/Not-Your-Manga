import { useEffect, useMemo, useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Files, MoreHorizontal, Plus, Search } from "lucide-react";
import { toast } from "sonner";

import { AdminConfirmDeleteDialog } from "@/components/admin/AdminConfirmDeleteDialog";
import { ChapterPageManagerDialog } from "@/components/admin/ChapterPageManagerDialog";
import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { AdminErrorState } from "@/components/admin/AdminErrorState";
import { AdminLoadingSkeleton } from "@/components/admin/AdminLoadingSkeleton";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  changeChapterPublicationStatus,
  createAdminChapter,
  deleteAdminChapter,
  listAdminChapters,
  updateAdminChapter,
} from "@/features/admin/chapters/chapter.functions";
import {
  adminCatalogueQueryKeys,
  adminChapterQueryKeys,
} from "@/features/admin/catalogue/catalogue.query-keys";
import { listAdminManga } from "@/features/admin/catalogue/catalogue.functions";
import type { AdminChapterListItem } from "@/features/admin/chapters/chapter.types";
import type { PublicationStatus } from "@/features/manga/schema";
import { ADMIN_QUERY_STALE_TIME } from "@/lib/admin/query-options";

const routeApi = getRouteApi("/admin/chapters");

const PAGE_SIZE = 10;
const MANGA_OPTIONS_PAGE_SIZE = 50;

const PUBLICATION_STATUS_OPTIONS: {
  value: PublicationStatus;
  label: string;
}[] = [
  { value: "draft", label: "Draft" },
  { value: "published", label: "Published" },
  { value: "archived", label: "Archived" },
];

const publicationTone = {
  published: "success",
  draft: "neutral",
  archived: "danger",
} as const;

type ChapterFormState = {
  mangaId: string;
  chapterNumber: string;
  title: string;
  volumeNumber: string;
  publicationStatus: PublicationStatus;
};

function emptyForm(mangaId = ""): ChapterFormState {
  return {
    mangaId,
    chapterNumber: "",
    title: "",
    volumeNumber: "",
    publicationStatus: "draft",
  };
}

function formFromChapter(chapter: AdminChapterListItem): ChapterFormState {
  return {
    mangaId: chapter.mangaId,
    chapterNumber: String(chapter.chapterNumber),
    title: chapter.title ?? "",
    volumeNumber:
      chapter.volumeNumber != null ? String(chapter.volumeNumber) : "",
    publicationStatus: chapter.publicationStatus,
  };
}

function validateForm(state: ChapterFormState) {
  const errors: Partial<Record<keyof ChapterFormState, string>> = {};
  if (!state.mangaId) errors.mangaId = "Select a manga.";
  const chapterNumber = Number(state.chapterNumber);
  if (
    state.chapterNumber.trim() === "" ||
    !Number.isFinite(chapterNumber) ||
    chapterNumber < 0
  ) {
    errors.chapterNumber = "Enter a chapter number of 0 or greater.";
  }
  if (state.volumeNumber.trim()) {
    const volume = Number(state.volumeNumber);
    if (!Number.isFinite(volume) || volume < 0) {
      errors.volumeNumber = "Enter a volume number of 0 or greater.";
    }
  }
  return errors;
}

function chapterLabel(chapter: {
  chapterNumber: number;
  title: string | null;
}) {
  return chapter.title
    ? `Ch. ${chapter.chapterNumber} — ${chapter.title}`
    : `Ch. ${chapter.chapterNumber}`;
}

function formatUpdatedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return formatDistanceToNow(date, { addSuffix: true });
}

function errorMessage(error: unknown): string | undefined {
  return error instanceof Error ? error.message : undefined;
}

export function AdminChaptersPage() {
  const search = routeApi.useSearch();
  const queryClient = useQueryClient();

  const [mangaId, setMangaId] = useState<string>(search.mangaId ?? "all");
  const [query, setQuery] = useState("");
  const [publicationStatus, setPublicationStatus] = useState<string>("all");
  const [page, setPage] = useState(1);

  const filters = useMemo(
    () => ({
      mangaId: mangaId === "all" ? null : mangaId,
      query,
      publicationStatus:
        publicationStatus === "all"
          ? null
          : (publicationStatus as PublicationStatus),
      sort: "updated_at" as const,
      page,
      pageSize: PAGE_SIZE,
    }),
    [mangaId, query, publicationStatus, page],
  );

  const chaptersQuery = useQuery({
    queryKey: adminChapterQueryKeys.list(filters),
    staleTime: ADMIN_QUERY_STALE_TIME,
    queryFn: async () => {
      const result = await listAdminChapters({ data: filters });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    placeholderData: (previous) => previous,
  });

  const mangaOptionsFilters = useMemo(
    () => ({
      page: 1,
      pageSize: MANGA_OPTIONS_PAGE_SIZE,
      sort: "title" as const,
    }),
    [],
  );

  const mangaOptionsQuery = useQuery({
    queryKey: adminCatalogueQueryKeys.mangaList(mangaOptionsFilters),
    staleTime: ADMIN_QUERY_STALE_TIME,
    queryFn: async () => {
      const result = await listAdminManga({ data: mangaOptionsFilters });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });
  const mangaOptions = mangaOptionsQuery.data?.items ?? [];

  function invalidateChaptersAndRelated() {
    void queryClient.invalidateQueries({ queryKey: adminChapterQueryKeys.all });
    void queryClient.invalidateQueries({
      queryKey: adminCatalogueQueryKeys.manga(),
    });
    void queryClient.invalidateQueries({
      queryKey: adminCatalogueQueryKeys.overview(),
    });
  }

  // ---- Editor dialog state ----
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingChapter, setEditingChapter] =
    useState<AdminChapterListItem | null>(null);
  const [form, setForm] = useState<ChapterFormState>(() =>
    emptyForm(search.mangaId),
  );
  const [baseline, setBaseline] = useState<ChapterFormState>(() =>
    emptyForm(search.mangaId),
  );
  const [errors, setErrors] = useState<
    Partial<Record<keyof ChapterFormState, string>>
  >({});
  const [unsavedOpen, setUnsavedOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminChapterListItem | null>(
    null,
  );
  const [pageManagerTarget, setPageManagerTarget] =
    useState<AdminChapterListItem | null>(null);

  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);

  useEffect(() => {
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (!editorOpen || !dirty) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty, editorOpen]);

  function openCreate() {
    setEditingChapter(null);
    const next = emptyForm(mangaId === "all" ? "" : mangaId);
    setForm(next);
    setBaseline(next);
    setErrors({});
    setEditorOpen(true);
  }

  function openEdit(chapter: AdminChapterListItem) {
    const next = formFromChapter(chapter);
    setEditingChapter(chapter);
    setForm(next);
    setBaseline(next);
    setErrors({});
    setEditorOpen(true);
  }

  function tryCloseEditor() {
    if (!dirty || saveMutation.isPending) {
      setEditorOpen(false);
      return;
    }
    setUnsavedOpen(true);
  }

  const saveMutation = useMutation({
    mutationFn: async (state: ChapterFormState) => {
      const payload = {
        mangaId: state.mangaId,
        chapterNumber: Number(state.chapterNumber),
        title: state.title.trim() || null,
        volumeNumber: state.volumeNumber.trim()
          ? Number(state.volumeNumber)
          : null,
        publicationStatus: state.publicationStatus,
      };

      if (editingChapter) {
        return updateAdminChapter({
          data: { ...payload, id: editingChapter.id },
        });
      }
      return createAdminChapter({ data: payload });
    },
    onSuccess: (result) => {
      if (!result.ok) {
        if (result.error.field) {
          setErrors((prev) => ({
            ...prev,
            [result.error.field as keyof ChapterFormState]:
              result.error.message,
          }));
        } else {
          toast.error(result.error.message);
        }
        return;
      }
      toast.success(editingChapter ? "Chapter updated." : "Chapter created.");
      invalidateChaptersAndRelated();
      setBaseline(form);
      setEditorOpen(false);
    },
    onError: (error) => {
      toast.error(errorMessage(error) ?? "Could not save chapter. Try again.");
    },
  });

  function saveChapter() {
    const nextErrors = validateForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    saveMutation.mutate(form);
  }

  const statusMutation = useMutation({
    mutationFn: async (input: {
      id: string;
      publicationStatus: PublicationStatus;
    }) => changeChapterPublicationStatus({ data: input }),
    onSuccess: (result, variables) => {
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(`Chapter marked ${variables.publicationStatus}.`);
      invalidateChaptersAndRelated();
    },
    onError: (error) => {
      toast.error(errorMessage(error) ?? "Could not update status. Try again.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (chapter: AdminChapterListItem) =>
      deleteAdminChapter({ data: { id: chapter.id } }),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success("Chapter deleted.");
      invalidateChaptersAndRelated();
      if (deleteTarget) {
        queryClient.removeQueries({
          queryKey: adminChapterQueryKeys.detail(deleteTarget.id),
        });
      }
      setDeleteTarget(null);
    },
    onError: (error) => {
      toast.error(
        errorMessage(error) ?? "Could not delete chapter. Try again.",
      );
    },
  });

  const data = chaptersQuery.data;
  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Chapters"
        description="Create drafts, manage metadata, and control publication status."
        actions={
          <Button type="button" className="min-h-11" onClick={openCreate}>
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            Create chapter
          </Button>
        }
      />
      <div className="grid gap-3 md:grid-cols-3">
        <Select
          value={mangaId}
          onValueChange={(value) => {
            setMangaId(value);
            setPage(1);
          }}
        >
          <SelectTrigger className="min-h-11" aria-label="Filter by manga">
            <SelectValue placeholder="Manga" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All manga</SelectItem>
            {mangaOptions.map((manga) => (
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
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search chapter or manga title…"
            className="min-h-11 pl-9"
            aria-label="Search chapters"
          />
        </div>
        <Select
          value={publicationStatus}
          onValueChange={(value) => {
            setPublicationStatus(value);
            setPage(1);
          }}
        >
          <SelectTrigger className="min-h-11" aria-label="Publication status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {PUBLICATION_STATUS_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <p className="font-meta text-xs text-muted-foreground">
        {data ? `${data.total} result${data.total === 1 ? "" : "s"}` : "\u00A0"}
      </p>

      {chaptersQuery.isPending ? (
        <AdminLoadingSkeleton rows={5} />
      ) : chaptersQuery.isError ? (
        <AdminErrorState
          description={
            errorMessage(chaptersQuery.error) ??
            "Could not load chapters. Try again."
          }
          onRetry={() => {
            void chaptersQuery.refetch();
          }}
        />
      ) : !data ? (
        <AdminLoadingSkeleton rows={5} />
      ) : data.items.length === 0 ? (
        <AdminEmptyState
          icon={Files}
          title="No chapters found"
          description="Create a chapter to begin building this title's catalogue."
          actionLabel="Create chapter"
          onAction={openCreate}
        />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-border bg-surface font-meta text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Manga</th>
                  <th className="px-4 py-3 font-medium">Chapter</th>
                  <th className="px-4 py-3 font-medium">Volume</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Pages</th>
                  <th className="px-4 py-3 font-medium">Updated</th>
                  <th className="px-4 py-3 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((chapter) => (
                  <tr key={chapter.id} className="bg-card">
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {chapter.mangaTitle}
                      </p>
                      <AdminStatusBadge
                        label={chapter.mangaPublicationStatus}
                        tone={publicationTone[chapter.mangaPublicationStatus]}
                        className="mt-1"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{chapterLabel(chapter)}</p>
                    </td>
                    <td className="px-4 py-3 font-meta">
                      {chapter.volumeNumber ?? "—"}
                    </td>
                    <td className="px-4 py-3">
                      <AdminStatusBadge
                        label={chapter.publicationStatus}
                        tone={publicationTone[chapter.publicationStatus]}
                      />
                    </td>
                    <td className="px-4 py-3 font-meta tabular-nums">
                      {chapter.pageCount}
                    </td>
                    <td className="px-4 py-3 font-meta text-muted-foreground">
                      {formatUpdatedAt(chapter.updatedAt)}
                    </td>
                    <td className="px-4 py-3">
                      <RowActions
                        chapter={chapter}
                        onEdit={() => openEdit(chapter)}
                        onManagePages={() => setPageManagerTarget(chapter)}
                        onDelete={() => setDeleteTarget(chapter)}
                        onChangeStatus={(status) =>
                          statusMutation.mutate({
                            id: chapter.id,
                            publicationStatus: status,
                          })
                        }
                        pending={statusMutation.isPending}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {data.items.map((chapter) => (
              <li
                key={chapter.id}
                className="space-y-3 rounded-lg border border-border bg-card p-4"
              >
                <div>
                  <p className="font-medium text-foreground">
                    {chapterLabel(chapter)}
                  </p>
                  <p className="font-meta text-xs text-muted-foreground">
                    {chapter.mangaTitle} · {formatUpdatedAt(chapter.updatedAt)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <AdminStatusBadge
                    label={chapter.publicationStatus}
                    tone={publicationTone[chapter.publicationStatus]}
                  />
                  <AdminStatusBadge label={`${chapter.pageCount} pages`} />
                </div>
                <RowActions
                  chapter={chapter}
                  onEdit={() => openEdit(chapter)}
                  onManagePages={() => setPageManagerTarget(chapter)}
                  onDelete={() => setDeleteTarget(chapter)}
                  onChangeStatus={(status) =>
                    statusMutation.mutate({
                      id: chapter.id,
                      publicationStatus: status,
                    })
                  }
                  pending={statusMutation.isPending}
                />
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between gap-3">
            <p className="font-meta text-xs text-muted-foreground">
              Page {data.page} of {totalPages}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}

      <Dialog
        open={editorOpen}
        onOpenChange={(open) => {
          if (!open) tryCloseEditor();
          else setEditorOpen(true);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-semibold">
              {editingChapter ? "Edit chapter" : "Create chapter"}
            </DialogTitle>
            <DialogDescription>
              {editingChapter
                ? "Update this chapter's metadata."
                : "Add a new chapter to the Supabase catalogue."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4">
            <div className="space-y-2">
              <Label htmlFor="chapter-manga">
                Manga <span className="text-destructive">*</span>
              </Label>
              <Select
                value={form.mangaId}
                onValueChange={(value) =>
                  setForm((prev) => ({ ...prev, mangaId: value }))
                }
                disabled={Boolean(editingChapter)}
              >
                <SelectTrigger id="chapter-manga" className="min-h-11">
                  <SelectValue placeholder="Choose manga" />
                </SelectTrigger>
                <SelectContent>
                  {mangaOptions.map((manga) => (
                    <SelectItem key={manga.id} value={manga.id}>
                      {manga.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.mangaId ? (
                <p className="text-sm text-destructive" role="alert">
                  {errors.mangaId}
                </p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="chapter-number">
                  Chapter number <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="chapter-number"
                  type="number"
                  min={0}
                  step="0.1"
                  className="min-h-11"
                  value={form.chapterNumber}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      chapterNumber: e.target.value,
                    }))
                  }
                  aria-invalid={Boolean(errors.chapterNumber)}
                />
                {errors.chapterNumber ? (
                  <p className="text-sm text-destructive" role="alert">
                    {errors.chapterNumber}
                  </p>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label htmlFor="chapter-volume">Volume (optional)</Label>
                <Input
                  id="chapter-volume"
                  type="number"
                  min={0}
                  className="min-h-11"
                  value={form.volumeNumber}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      volumeNumber: e.target.value,
                    }))
                  }
                  aria-invalid={Boolean(errors.volumeNumber)}
                />
                {errors.volumeNumber ? (
                  <p className="text-sm text-destructive" role="alert">
                    {errors.volumeNumber}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="chapter-title">Chapter title (optional)</Label>
              <Input
                id="chapter-title"
                className="min-h-11"
                value={form.title}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, title: e.target.value }))
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="chapter-status">Publication status</Label>
              <Select
                value={form.publicationStatus}
                onValueChange={(value) =>
                  setForm((prev) => ({
                    ...prev,
                    publicationStatus: value as PublicationStatus,
                  }))
                }
              >
                <SelectTrigger id="chapter-status" className="min-h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PUBLICATION_STATUS_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.publicationStatus ? (
                <p className="text-sm text-destructive" role="alert">
                  {errors.publicationStatus}
                </p>
              ) : (
                <p className="font-meta text-xs text-muted-foreground">
                  The parent manga must be published before a chapter can be
                  published.
                </p>
              )}
            </div>

            <div className="rounded-md border border-dashed border-border bg-surface p-3">
              {editingChapter ? (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => setPageManagerTarget(editingChapter)}
                >
                  Manage pages
                </Button>
              ) : (
                <p className="font-meta text-xs text-muted-foreground">
                  Save the chapter first, then upload pages.
                </p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={tryCloseEditor}
              disabled={saveMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="min-h-11"
              onClick={saveChapter}
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={unsavedOpen} onOpenChange={setUnsavedOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Discard unsaved changes?</DialogTitle>
            <DialogDescription>
              Your edits will be lost if you leave this form.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setUnsavedOpen(false)}
            >
              Keep editing
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="min-h-11"
              onClick={() => {
                setUnsavedOpen(false);
                setEditorOpen(false);
              }}
            >
              Discard
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AdminConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete chapter?"
        description={`Deleting "${deleteTarget ? chapterLabel(deleteTarget) : ""}" permanently removes it. Chapters with page records cannot be deleted until media cleanup is available.`}
        confirmPhrase={deleteTarget ? chapterLabel(deleteTarget) : ""}
        pending={deleteMutation.isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteMutation.mutate(deleteTarget);
        }}
      />

      {pageManagerTarget ? (
        <ChapterPageManagerDialog
          open={Boolean(pageManagerTarget)}
          onOpenChange={(open) => {
            if (!open) setPageManagerTarget(null);
          }}
          chapterId={pageManagerTarget.id}
          chapterLabel={`${pageManagerTarget.mangaTitle} · ${chapterLabel(pageManagerTarget)}`}
        />
      ) : null}
    </div>
  );
}

function RowActions({
  chapter,
  onEdit,
  onManagePages,
  onDelete,
  onChangeStatus,
  pending,
}: {
  chapter: AdminChapterListItem;
  onEdit: () => void;
  onManagePages: () => void;
  onDelete: () => void;
  onChangeStatus: (status: PublicationStatus) => void;
  pending: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="min-h-11 min-w-11"
          aria-label={`Actions for ${chapterLabel(chapter)}`}
        >
          <MoreHorizontal className="h-4 w-4" strokeWidth={1.5} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onEdit}>Edit</DropdownMenuItem>
        <DropdownMenuItem onClick={onManagePages}>
          Manage pages
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {chapter.publicationStatus !== "published" ? (
          <DropdownMenuItem
            disabled={pending}
            onClick={() => onChangeStatus("published")}
          >
            Publish
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            disabled={pending}
            onClick={() => onChangeStatus("draft")}
          >
            Unpublish
          </DropdownMenuItem>
        )}
        {chapter.publicationStatus !== "archived" ? (
          <DropdownMenuItem
            disabled={pending}
            onClick={() => onChangeStatus("archived")}
          >
            Archive
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            disabled={pending}
            onClick={() => onChangeStatus("draft")}
          >
            Restore to draft
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onClick={onDelete}
        >
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
