import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  BookOpen,
  MoreHorizontal,
  Plus,
  Search,
  Settings2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { AdminConfirmDeleteDialog } from "@/components/admin/AdminConfirmDeleteDialog";
import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { AdminErrorState } from "@/components/admin/AdminErrorState";
import { AdminLoadingSkeleton } from "@/components/admin/AdminLoadingSkeleton";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Textarea } from "@/components/ui/textarea";
import {
  changeMangaPublicationStatus,
  createAdminManga,
  createGenre,
  deleteAdminManga,
  deleteUnusedGenre,
  listAdminManga,
  listGenres,
  renameGenre,
  updateAdminManga,
} from "@/features/admin/catalogue/catalogue.functions";
import { adminCatalogueQueryKeys } from "@/features/admin/catalogue/catalogue.query-keys";
import type {
  AdminGenre,
  AdminMangaListItem,
} from "@/features/admin/catalogue/catalogue.types";
import type {
  MangaType,
  PublicationStatus,
  SeriesStatus,
} from "@/features/manga/schema";
import { ADMIN_QUERY_STALE_TIME } from "@/lib/admin/query-options";
import { MangaCoverPanel } from "@/components/admin/MangaCoverPanel";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const PAGE_SIZE = 10;

const MANGA_TYPE_OPTIONS: { value: MangaType; label: string }[] = [
  { value: "manga", label: "Manga" },
  { value: "manhwa", label: "Manhwa" },
  { value: "manhua", label: "Manhua" },
];

const SERIES_STATUS_OPTIONS: { value: SeriesStatus; label: string }[] = [
  { value: "ongoing", label: "Ongoing" },
  { value: "completed", label: "Completed" },
  { value: "hiatus", label: "Hiatus" },
  { value: "cancelled", label: "Cancelled" },
];

const PUBLICATION_STATUS_OPTIONS: {
  value: PublicationStatus;
  label: string;
}[] = [
  { value: "draft", label: "Draft" },
  { value: "published", label: "Published" },
  { value: "archived", label: "Archived" },
];

const SORT_OPTIONS: {
  value: "updated_at" | "created_at" | "title";
  label: string;
}[] = [
  { value: "updated_at", label: "Last updated" },
  { value: "created_at", label: "Recently added" },
  { value: "title", label: "Title" },
];

const publicationTone = {
  published: "success",
  draft: "neutral",
  archived: "danger",
} as const;

type MangaFormState = {
  title: string;
  alternativeTitles: string;
  slug: string;
  synopsis: string;
  author: string;
  artist: string;
  serialization: string;
  mangaType: MangaType;
  seriesStatus: SeriesStatus;
  publicationStatus: PublicationStatus;
  releaseYear: string;
  genreIds: number[];
};

const emptyForm: MangaFormState = {
  title: "",
  alternativeTitles: "",
  slug: "",
  synopsis: "",
  author: "",
  artist: "",
  serialization: "",
  mangaType: "manga",
  seriesStatus: "ongoing",
  publicationStatus: "draft",
  releaseYear: "",
  genreIds: [],
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function formFromManga(
  manga: AdminMangaListItem & { genreIds?: number[] },
): MangaFormState {
  return {
    title: manga.title,
    alternativeTitles: manga.alternativeTitles.join(", "),
    slug: manga.slug,
    synopsis: manga.synopsis,
    author: manga.author,
    artist: manga.artist ?? "",
    serialization: manga.serialization ?? "",
    mangaType: manga.mangaType,
    seriesStatus: manga.seriesStatus,
    publicationStatus: manga.publicationStatus,
    releaseYear: manga.releaseYear != null ? String(manga.releaseYear) : "",
    genreIds: manga.genres.map((genre) => genre.id),
  };
}

function validateForm(state: MangaFormState) {
  const errors: Partial<Record<keyof MangaFormState, string>> = {};
  if (!state.title.trim()) errors.title = "Title is required.";
  if (!state.slug.trim()) {
    errors.slug = "Slug is required.";
  } else if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(state.slug.trim())) {
    errors.slug = "Use lowercase letters, numbers, and single hyphens.";
  }
  if (!state.synopsis.trim()) errors.synopsis = "Synopsis is required.";
  if (!state.author.trim()) errors.author = "Author is required.";
  if (state.releaseYear.trim()) {
    const year = Number(state.releaseYear);
    if (!Number.isFinite(year) || year < 1900 || year > 2100) {
      errors.releaseYear = "Enter a year between 1900 and 2100.";
    }
  }
  return errors;
}

function formatUpdatedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return formatDistanceToNow(date, { addSuffix: true });
}

function errorMessage(error: unknown): string | undefined {
  return error instanceof Error ? error.message : undefined;
}

export function AdminMangaPage() {
  const queryClient = useQueryClient();

  const [query, setQuery] = useState("");
  const [publicationStatus, setPublicationStatus] = useState<string>("all");
  const [mangaType, setMangaType] = useState<string>("all");
  const [seriesStatus, setSeriesStatus] = useState<string>("all");
  const [genreId, setGenreId] = useState<string>("all");
  const [sort, setSort] = useState<"updated_at" | "created_at" | "title">(
    "updated_at",
  );
  const [page, setPage] = useState(1);

  const filters = useMemo(
    () => ({
      query,
      publicationStatus:
        publicationStatus === "all"
          ? null
          : (publicationStatus as PublicationStatus),
      mangaType: mangaType === "all" ? null : (mangaType as MangaType),
      seriesStatus:
        seriesStatus === "all" ? null : (seriesStatus as SeriesStatus),
      genreId: genreId === "all" ? null : Number(genreId),
      sort,
      page,
      pageSize: PAGE_SIZE,
    }),
    [query, publicationStatus, mangaType, seriesStatus, genreId, sort, page],
  );

  const mangaQuery = useQuery({
    queryKey: adminCatalogueQueryKeys.mangaList(filters),
    staleTime: ADMIN_QUERY_STALE_TIME,
    queryFn: async () => {
      const result = await listAdminManga({ data: filters });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    placeholderData: (previous) => previous,
  });

  const genresQuery = useQuery({
    queryKey: adminCatalogueQueryKeys.genres(),
    staleTime: ADMIN_QUERY_STALE_TIME,
    queryFn: async () => {
      const result = await listGenres();
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });
  const genres = genresQuery.data ?? [];

  function invalidateMangaAndOverview() {
    void queryClient.invalidateQueries({
      queryKey: adminCatalogueQueryKeys.manga(),
    });
    void queryClient.invalidateQueries({
      queryKey: adminCatalogueQueryKeys.overview(),
    });
  }

  // ---- Editor dialog state ----
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingManga, setEditingManga] = useState<AdminMangaListItem | null>(
    null,
  );
  const [form, setForm] = useState<MangaFormState>(emptyForm);
  const [baseline, setBaseline] = useState<MangaFormState>(emptyForm);
  const [errors, setErrors] = useState<
    Partial<Record<keyof MangaFormState, string>>
  >({});
  const [unsavedOpen, setUnsavedOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminMangaListItem | null>(
    null,
  );
  const [manageGenresOpen, setManageGenresOpen] = useState(false);
  const [editorTab, setEditorTab] = useState<"details" | "cover">("details");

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
    setEditingManga(null);
    setForm(emptyForm);
    setBaseline(emptyForm);
    setErrors({});
    setEditorTab("details");
    setEditorOpen(true);
  }

  function openEdit(
    manga: AdminMangaListItem,
    options?: { tab?: "details" | "cover" },
  ) {
    const next = formFromManga(manga);
    setEditingManga(manga);
    setForm(next);
    setBaseline(next);
    setErrors({});
    setEditorTab(options?.tab ?? "details");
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
    mutationFn: async (state: MangaFormState) => {
      const payload = {
        slug: state.slug.trim(),
        title: state.title.trim(),
        alternativeTitles: state.alternativeTitles
          .split(",")
          .map((title) => title.trim())
          .filter(Boolean),
        synopsis: state.synopsis.trim(),
        author: state.author.trim(),
        artist: state.artist.trim() || null,
        serialization: state.serialization.trim() || null,
        mangaType: state.mangaType,
        seriesStatus: state.seriesStatus,
        publicationStatus: state.publicationStatus,
        releaseYear: state.releaseYear.trim()
          ? Number(state.releaseYear)
          : null,
        genreIds: state.genreIds,
      };

      if (editingManga) {
        return updateAdminManga({ data: { ...payload, id: editingManga.id } });
      }
      return createAdminManga({ data: payload });
    },
    onSuccess: (result) => {
      if (!result.ok) {
        if (result.error.field) {
          setErrors((prev) => ({
            ...prev,
            [result.error.field as keyof MangaFormState]: result.error.message,
          }));
        } else {
          toast.error(result.error.message);
        }
        return;
      }
      toast.success(editingManga ? "Manga updated." : "Manga created.");
      invalidateMangaAndOverview();
      if (editingManga) {
        void queryClient.invalidateQueries({
          queryKey: adminCatalogueQueryKeys.mangaDetail(editingManga.id),
        });
      }
      setBaseline(form);
      setEditorOpen(false);
    },
    onError: (error) => {
      toast.error(errorMessage(error) ?? "Could not save manga. Try again.");
    },
  });

  function saveManga() {
    const nextErrors = validateForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    saveMutation.mutate(form);
  }

  const statusMutation = useMutation({
    mutationFn: async (input: {
      id: string;
      publicationStatus: PublicationStatus;
    }) => changeMangaPublicationStatus({ data: input }),
    onSuccess: (result, variables) => {
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(`Manga marked ${variables.publicationStatus}.`);
      invalidateMangaAndOverview();
    },
    onError: (error) => {
      toast.error(errorMessage(error) ?? "Could not update status. Try again.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (manga: AdminMangaListItem) =>
      deleteAdminManga({
        data: { id: manga.id, confirmationTitle: manga.title },
      }),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success("Manga deleted.");
      invalidateMangaAndOverview();
      if (deleteTarget) {
        queryClient.removeQueries({
          queryKey: adminCatalogueQueryKeys.mangaDetail(deleteTarget.id),
        });
      }
      setDeleteTarget(null);
    },
    onError: (error) => {
      toast.error(errorMessage(error) ?? "Could not delete manga. Try again.");
    },
  });

  const data = mangaQuery.data;
  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Manga"
        description="Manage titles, metadata, and publication status."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setManageGenresOpen(true)}
            >
              <Settings2 className="h-4 w-4" strokeWidth={1.5} />
              Manage genres
            </Button>
            <Button type="button" className="min-h-11" onClick={openCreate}>
              <Plus className="h-4 w-4" strokeWidth={1.5} />
              Add manga
            </Button>
          </>
        }
      />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
        <div className="relative xl:col-span-2">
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
            placeholder="Search title or slug…"
            className="min-h-11 pl-9"
            aria-label="Search manga"
          />
        </div>
        <Select
          value={publicationStatus}
          onValueChange={(value) => {
            setPublicationStatus(value);
            setPage(1);
          }}
        >
          <SelectTrigger
            className="min-h-11"
            aria-label="Filter by publication status"
          >
            <SelectValue placeholder="Publication status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All publication statuses</SelectItem>
            {PUBLICATION_STATUS_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={seriesStatus}
          onValueChange={(value) => {
            setSeriesStatus(value);
            setPage(1);
          }}
        >
          <SelectTrigger
            className="min-h-11"
            aria-label="Filter by series status"
          >
            <SelectValue placeholder="Series status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All series statuses</SelectItem>
            {SERIES_STATUS_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={mangaType}
          onValueChange={(value) => {
            setMangaType(value);
            setPage(1);
          }}
        >
          <SelectTrigger className="min-h-11" aria-label="Filter by type">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {MANGA_TYPE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={genreId}
          onValueChange={(value) => {
            setGenreId(value);
            setPage(1);
          }}
        >
          <SelectTrigger className="min-h-11" aria-label="Filter by genre">
            <SelectValue placeholder="Genre" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All genres</SelectItem>
            {genres.map((genre) => (
              <SelectItem key={genre.id} value={String(genre.id)}>
                {genre.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-meta text-xs text-muted-foreground">
          {data
            ? `${data.total} result${data.total === 1 ? "" : "s"}`
            : "\u00A0"}
        </p>
        <Select
          value={sort}
          onValueChange={(value) => setSort(value as typeof sort)}
        >
          <SelectTrigger className="min-h-11 w-44" aria-label="Sort manga">
            <SelectValue placeholder="Sort" />
          </SelectTrigger>
          <SelectContent>
            {SORT_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {mangaQuery.isPending ? (
        <AdminLoadingSkeleton rows={5} />
      ) : mangaQuery.isError ? (
        <AdminErrorState
          description={
            errorMessage(mangaQuery.error) ?? "Could not load manga. Try again."
          }
          onRetry={() => {
            void mangaQuery.refetch();
          }}
        />
      ) : !data ? (
        <AdminLoadingSkeleton rows={5} />
      ) : data.items.length === 0 ? (
        <AdminEmptyState
          icon={BookOpen}
          title="No manga match"
          description="Adjust filters or add a new title to the catalogue."
          actionLabel="Add manga"
          onAction={openCreate}
        />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-border bg-surface font-meta text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Cover</th>
                  <th className="px-4 py-3 font-medium">Title</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Chapters</th>
                  <th className="px-4 py-3 font-medium">Rating</th>
                  <th className="px-4 py-3 font-medium">Updated</th>
                  <th className="px-4 py-3 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((manga) => (
                  <tr key={manga.id} className="bg-card">
                    <td className="px-4 py-3">
                      <CoverThumbnail
                        coverId={manga.activeCoverId}
                        title={manga.title}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {manga.title}
                      </p>
                      <p className="font-meta text-xs text-muted-foreground">
                        /{manga.slug}
                      </p>
                    </td>
                    <td className="px-4 py-3 capitalize">{manga.mangaType}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <AdminStatusBadge
                          label={manga.publicationStatus}
                          tone={publicationTone[manga.publicationStatus]}
                        />
                        <span className="font-meta text-[11px] capitalize text-muted-foreground">
                          {manga.seriesStatus}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-meta tabular-nums">
                      {manga.publishedChapterCount}/{manga.totalChapterCount}
                    </td>
                    <td className="px-4 py-3 font-meta tabular-nums">
                      {manga.ratingCount > 0
                        ? manga.ratingAverage.toFixed(1)
                        : "—"}
                    </td>
                    <td className="px-4 py-3 font-meta text-muted-foreground">
                      {formatUpdatedAt(manga.updatedAt)}
                    </td>
                    <td className="px-4 py-3">
                      <RowActions
                        manga={manga}
                        onEdit={() => openEdit(manga)}
                        onManageCover={() => openEdit(manga, { tab: "cover" })}
                        onDelete={() => setDeleteTarget(manga)}
                        onChangeStatus={(status) =>
                          statusMutation.mutate({
                            id: manga.id,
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
            {data.items.map((manga) => (
              <li
                key={manga.id}
                className="rounded-lg border border-border bg-card p-4"
              >
                <div className="flex gap-3">
                  <CoverThumbnail
                    coverId={manga.activeCoverId}
                    title={manga.title}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground">{manga.title}</p>
                    <p className="font-meta text-xs capitalize text-muted-foreground">
                      {manga.mangaType} · {manga.publishedChapterCount}/
                      {manga.totalChapterCount} ch ·{" "}
                      {formatUpdatedAt(manga.updatedAt)}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <AdminStatusBadge
                        label={manga.publicationStatus}
                        tone={publicationTone[manga.publicationStatus]}
                      />
                      <AdminStatusBadge label={manga.seriesStatus} />
                    </div>
                  </div>
                  <RowActions
                    manga={manga}
                    onEdit={() => openEdit(manga)}
                    onManageCover={() => openEdit(manga, { tab: "cover" })}
                    onDelete={() => setDeleteTarget(manga)}
                    onChangeStatus={(status) =>
                      statusMutation.mutate({
                        id: manga.id,
                        publicationStatus: status,
                      })
                    }
                    pending={statusMutation.isPending}
                  />
                </div>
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
        <DialogContent
          overlayClassName="bg-[rgb(var(--overlay)/0.5)]"
          className="flex max-h-[100dvh] w-full max-w-[min(880px,100vw)] flex-col gap-0 overflow-hidden p-0 max-sm:left-0 max-sm:top-0 max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none sm:max-h-[90vh]"
        >
          <DialogHeader className="shrink-0 space-y-1.5 border-b border-border px-6 py-5 text-left">
            <DialogTitle className="font-semibold">
              {editingManga ? "Edit manga" : "Add manga"}
            </DialogTitle>
            <DialogDescription>
              {editingManga
                ? "Update catalogue metadata and cover art for this title."
                : "Create a new title in the Supabase catalogue."}
            </DialogDescription>
          </DialogHeader>

          <Tabs
            value={editorTab}
            onValueChange={(value) =>
              setEditorTab(value === "cover" ? "cover" : "details")
            }
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="shrink-0 border-b border-border px-6 pt-3">
              <TabsList className="mb-3 grid h-11 w-full grid-cols-2 sm:w-auto">
                <TabsTrigger value="details" className="min-h-9 px-4">
                  Details
                </TabsTrigger>
                <TabsTrigger value="cover" className="min-h-9 px-4">
                  Cover
                </TabsTrigger>
              </TabsList>
            </div>

            <ScrollArea className="min-h-0 flex-1 [&>[data-radix-scroll-area-viewport]]:max-h-[min(60vh,560px)] max-sm:[&>[data-radix-scroll-area-viewport]]:max-h-[calc(100dvh-13rem)]">
              <TabsContent
                value="details"
                className="mt-0 space-y-4 px-6 py-5 focus-visible:ring-0"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    id="title"
                    label="Primary title"
                    required
                    error={errors.title}
                    value={form.title}
                    onChange={(value) =>
                      setForm((prev) => ({
                        ...prev,
                        title: value,
                        slug: editingManga ? prev.slug : slugify(value),
                      }))
                    }
                  />
                  <Field
                    id="slug"
                    label="URL slug"
                    required
                    error={errors.slug}
                    value={form.slug}
                    onChange={(value) =>
                      setForm((prev) => ({ ...prev, slug: slugify(value) }))
                    }
                  />
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="alternativeTitles">
                      Alternative titles
                    </Label>
                    <Input
                      id="alternativeTitles"
                      className="min-h-11"
                      value={form.alternativeTitles}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          alternativeTitles: e.target.value,
                        }))
                      }
                      placeholder="Original title, romanized title"
                    />
                    <p className="font-meta text-xs text-muted-foreground">
                      Optional. Comma-separated.
                    </p>
                  </div>
                  <Field
                    id="author"
                    label="Author"
                    required
                    error={errors.author}
                    value={form.author}
                    onChange={(value) =>
                      setForm((prev) => ({ ...prev, author: value }))
                    }
                  />
                  <Field
                    id="artist"
                    label="Artist"
                    value={form.artist}
                    onChange={(value) =>
                      setForm((prev) => ({ ...prev, artist: value }))
                    }
                  />
                  <Field
                    id="serialization"
                    label="Serialization"
                    value={form.serialization}
                    onChange={(value) =>
                      setForm((prev) => ({ ...prev, serialization: value }))
                    }
                  />
                  <Field
                    id="releaseYear"
                    label="Release year"
                    error={errors.releaseYear}
                    value={form.releaseYear}
                    onChange={(value) =>
                      setForm((prev) => ({ ...prev, releaseYear: value }))
                    }
                  />
                  <div className="space-y-2">
                    <Label htmlFor="mangaType">Type</Label>
                    <Select
                      value={form.mangaType}
                      onValueChange={(value) =>
                        setForm((prev) => ({
                          ...prev,
                          mangaType: value as MangaType,
                        }))
                      }
                    >
                      <SelectTrigger id="mangaType" className="min-h-11">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {MANGA_TYPE_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="seriesStatus">Series status</Label>
                    <Select
                      value={form.seriesStatus}
                      onValueChange={(value) =>
                        setForm((prev) => ({
                          ...prev,
                          seriesStatus: value as SeriesStatus,
                        }))
                      }
                    >
                      <SelectTrigger id="seriesStatus" className="min-h-11">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SERIES_STATUS_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="publicationStatus">
                      Publication status
                    </Label>
                    <Select
                      value={form.publicationStatus}
                      onValueChange={(value) =>
                        setForm((prev) => ({
                          ...prev,
                          publicationStatus: value as PublicationStatus,
                        }))
                      }
                    >
                      <SelectTrigger
                        id="publicationStatus"
                        className="min-h-11"
                      >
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
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="synopsis">
                        Synopsis <span className="text-destructive">*</span>
                      </Label>
                      <span className="font-meta text-xs text-muted-foreground">
                        {form.synopsis.length}/10000
                      </span>
                    </div>
                    <Textarea
                      id="synopsis"
                      value={form.synopsis}
                      maxLength={10000}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          synopsis: e.target.value,
                        }))
                      }
                      className="min-h-28"
                      aria-invalid={Boolean(errors.synopsis)}
                    />
                    {errors.synopsis ? (
                      <p className="text-sm text-destructive" role="alert">
                        {errors.synopsis}
                      </p>
                    ) : null}
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label>Genres</Label>
                    {genresQuery.isPending ? (
                      <p className="font-meta text-xs text-muted-foreground">
                        Loading genres…
                      </p>
                    ) : genres.length === 0 ? (
                      <p className="font-meta text-xs text-muted-foreground">
                        No genres yet. Add one from “Manage genres”.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 rounded-md border border-border p-3 sm:grid-cols-3">
                        {genres.map((genre) => {
                          const checked = form.genreIds.includes(genre.id);
                          return (
                            <label
                              key={genre.id}
                              className="flex min-h-11 items-center gap-2 text-sm"
                            >
                              <Checkbox
                                checked={checked}
                                onCheckedChange={(value) =>
                                  setForm((prev) => ({
                                    ...prev,
                                    genreIds:
                                      value === true
                                        ? [...prev.genreIds, genre.id]
                                        : prev.genreIds.filter(
                                            (id) => id !== genre.id,
                                          ),
                                  }))
                                }
                              />
                              {genre.name}
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </TabsContent>

              <TabsContent
                value="cover"
                className="mt-0 px-6 py-5 focus-visible:ring-0"
              >
                <MangaCoverPanel
                  mangaId={editingManga?.id ?? ""}
                  mangaTitle={
                    editingManga?.title || form.title || "Untitled manga"
                  }
                  enabled={Boolean(editingManga)}
                />
              </TabsContent>
            </ScrollArea>
          </Tabs>

          <DialogFooter className="shrink-0 border-t border-border px-6 py-4">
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
              onClick={saveManga}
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
        title="Delete manga?"
        description={`Deleting "${deleteTarget?.title ?? ""}" permanently removes it. Manga with covers or chapter pages cannot be deleted until media cleanup is available.`}
        confirmPhrase={deleteTarget?.title ?? ""}
        pending={deleteMutation.isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteMutation.mutate(deleteTarget);
        }}
      />

      <ManageGenresDialog
        open={manageGenresOpen}
        onOpenChange={setManageGenresOpen}
        genres={genres}
        loading={genresQuery.isPending}
      />
    </div>
  );
}

function CoverThumbnail({
  coverId,
  title,
  size = "sm",
}: {
  coverId: string | null;
  title: string;
  size?: "sm" | "lg";
}) {
  const dimensions = size === "lg" ? "h-20 w-14" : "h-14 w-10";
  if (!coverId) {
    return (
      <div
        className={`grid ${dimensions} shrink-0 place-items-center rounded bg-surface text-muted-foreground`}
        title="No cover uploaded"
      >
        <BookOpen className="h-4 w-4" strokeWidth={1.5} aria-hidden />
      </div>
    );
  }
  return (
    <img
      src={`/media/covers/${coverId}?preview=1`}
      alt={`${title} cover`}
      className={`${dimensions} shrink-0 rounded object-cover bg-surface`}
    />
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  required,
  error,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  error?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        {label}
        {required ? (
          <span className="text-destructive"> *</span>
        ) : (
          <span className="font-meta text-xs text-muted-foreground">
            {" "}
            (optional)
          </span>
        )}
      </Label>
      <Input
        id={id}
        className="min-h-11"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function RowActions({
  manga,
  onEdit,
  onManageCover,
  onDelete,
  onChangeStatus,
  pending,
}: {
  manga: AdminMangaListItem;
  onEdit: () => void;
  onManageCover: () => void;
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
          aria-label={`Actions for ${manga.title}`}
        >
          <MoreHorizontal className="h-4 w-4" strokeWidth={1.5} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link to="/manga/$slug" params={{ slug: manga.slug }}>
            View public page
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onEdit}>Edit</DropdownMenuItem>
        <DropdownMenuItem onClick={onManageCover}>
          Manage cover
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/admin/chapters" search={{ mangaId: manga.id }}>
            Manage chapters
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {manga.publicationStatus !== "published" ? (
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
        {manga.publicationStatus !== "archived" ? (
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

function ManageGenresDialog({
  open,
  onOpenChange,
  genres,
  loading,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  genres: AdminGenre[];
  loading: boolean;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState("");

  function invalidateGenres() {
    void queryClient.invalidateQueries({
      queryKey: adminCatalogueQueryKeys.genres(),
    });
    void queryClient.invalidateQueries({
      queryKey: adminCatalogueQueryKeys.manga(),
    });
  }

  const createMutation = useMutation({
    mutationFn: async () =>
      createGenre({ data: { name: name.trim(), slug: slug.trim() } }),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success("Genre created.");
      setName("");
      setSlug("");
      invalidateGenres();
    },
    onError: (error) => {
      toast.error(errorMessage(error) ?? "Could not create genre.");
    },
  });

  const renameMutation = useMutation({
    mutationFn: async (input: { id: number; name: string }) =>
      renameGenre({ data: input }),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success("Genre renamed.");
      setRenamingId(null);
      invalidateGenres();
    },
    onError: (error) => {
      toast.error(errorMessage(error) ?? "Could not rename genre.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => deleteUnusedGenre({ data: { id } }),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success("Genre deleted.");
      invalidateGenres();
    },
    onError: (error) => {
      toast.error(errorMessage(error) ?? "Could not delete genre.");
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-semibold">Manage genres</DialogTitle>
          <DialogDescription>
            Create, rename, or remove genres used across the catalogue.
          </DialogDescription>
        </DialogHeader>

        <form
          className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || !slug.trim() || createMutation.isPending)
              return;
            createMutation.mutate();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="genre-name">Name</Label>
            <Input
              id="genre-name"
              className="min-h-11"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSlug((prev) => (prev ? prev : slugify(e.target.value)));
              }}
              placeholder="Slice of Life"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="genre-slug">Slug</Label>
            <Input
              id="genre-slug"
              className="min-h-11"
              value={slug}
              onChange={(e) => setSlug(slugify(e.target.value))}
              placeholder="slice-of-life"
            />
          </div>
          <div className="flex items-end">
            <Button
              type="submit"
              className="min-h-11 w-full sm:w-auto"
              disabled={createMutation.isPending}
            >
              {createMutation.isPending ? "Adding…" : "Add"}
            </Button>
          </div>
        </form>

        <div className="space-y-2">
          {loading ? (
            <p className="font-meta text-xs text-muted-foreground">
              Loading genres…
            </p>
          ) : genres.length === 0 ? (
            <p className="font-meta text-xs text-muted-foreground">
              No genres yet.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {genres.map((genre) => (
                <li
                  key={genre.id}
                  className="flex items-center gap-2 px-3 py-2"
                >
                  {renamingId === genre.id ? (
                    <>
                      <Input
                        className="min-h-11 flex-1"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        autoFocus
                      />
                      <Button
                        type="button"
                        size="sm"
                        className="min-h-11"
                        disabled={renameMutation.isPending}
                        onClick={() => {
                          if (!renameValue.trim()) return;
                          renameMutation.mutate({
                            id: genre.id,
                            name: renameValue.trim(),
                          });
                        }}
                      >
                        Save
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="min-h-11"
                        onClick={() => setRenamingId(null)}
                      >
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">
                          {genre.name}
                        </p>
                        <p className="font-meta text-xs text-muted-foreground">
                          /{genre.slug}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="min-h-11"
                        onClick={() => {
                          setRenamingId(genre.id);
                          setRenameValue(genre.name);
                        }}
                      >
                        Rename
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="min-h-11 min-w-11 text-destructive hover:text-destructive"
                        aria-label={`Delete ${genre.name}`}
                        disabled={deleteMutation.isPending}
                        onClick={() => deleteMutation.mutate(genre.id)}
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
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
