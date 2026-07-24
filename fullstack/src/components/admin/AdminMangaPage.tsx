import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { MoreHorizontal, Plus, Search, BookOpen } from "lucide-react";
import { toast } from "sonner";

import { AdminConfirmDeleteDialog } from "@/components/admin/AdminConfirmDeleteDialog";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
  ADMIN_FIXTURE_NOTICE,
  GENRE_OPTIONS,
  initialAdminManga,
} from "@/lib/admin/fixtures";
import type { AdminManga, MangaStatus, MangaType } from "@/lib/admin/types";

type MangaFormState = {
  title: string;
  altTitle: string;
  slug: string;
  synopsis: string;
  author: string;
  artist: string;
  type: MangaType;
  status: MangaStatus;
  releaseYear: string;
  genres: string;
};

const emptyForm: MangaFormState = {
  title: "",
  altTitle: "",
  slug: "",
  synopsis: "",
  author: "",
  artist: "",
  type: "manga",
  status: "draft",
  releaseYear: String(new Date().getFullYear()),
  genres: "",
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function formFromManga(manga: AdminManga): MangaFormState {
  return {
    title: manga.title,
    altTitle: manga.altTitle,
    slug: manga.slug,
    synopsis: manga.synopsis,
    author: manga.author,
    artist: manga.artist,
    type: manga.type,
    status: manga.status,
    releaseYear: String(manga.releaseYear),
    genres: manga.genres.join(", "),
  };
}

export function AdminMangaPage() {
  const [items, setItems] = useState(initialAdminManga);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [type, setType] = useState<string>("all");
  const [genre, setGenre] = useState<string>("all");
  const [sort, setSort] = useState("updated");
  const [page, setPage] = useState(1);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<MangaFormState>(emptyForm);
  const [baseline, setBaseline] = useState<MangaFormState>(emptyForm);
  const [errors, setErrors] = useState<
    Partial<Record<keyof MangaFormState, string>>
  >({});
  const [deleteTarget, setDeleteTarget] = useState<AdminManga | null>(null);
  const pageSize = 5;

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

  const filtered = useMemo(() => {
    let next = [...items];
    const q = query.trim().toLowerCase();
    if (q) {
      next = next.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.slug.includes(q) ||
          item.author.toLowerCase().includes(q),
      );
    }
    if (status !== "all") next = next.filter((item) => item.status === status);
    if (type !== "all") next = next.filter((item) => item.type === type);
    if (genre !== "all") {
      next = next.filter((item) => item.genres.includes(genre));
    }
    if (sort === "title") {
      next.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sort === "chapters") {
      next.sort((a, b) => b.chapterCount - a.chapterCount);
    }
    return next;
  }, [items, query, status, type, genre, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageItems = filtered.slice((page - 1) * pageSize, page * pageSize);

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setBaseline(emptyForm);
    setErrors({});
    setEditorOpen(true);
  }

  function openEdit(manga: AdminManga) {
    const next = formFromManga(manga);
    setEditingId(manga.id);
    setForm(next);
    setBaseline(next);
    setErrors({});
    setEditorOpen(true);
  }

  function validate(state: MangaFormState) {
    const next: Partial<Record<keyof MangaFormState, string>> = {};
    if (!state.title.trim()) next.title = "Title is required.";
    if (!state.slug.trim()) next.slug = "Slug is required.";
    if (!state.synopsis.trim()) next.synopsis = "Synopsis is required.";
    if (!state.author.trim()) next.author = "Author is required.";
    if (!state.artist.trim()) next.artist = "Artist is required.";
    const year = Number(state.releaseYear);
    if (!Number.isFinite(year) || year < 1900 || year > 2100) {
      next.releaseYear = "Enter a valid year.";
    }
    return next;
  }

  function saveManga() {
    const nextErrors = validate(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const genres = form.genres
      .split(",")
      .map((g) => g.trim())
      .filter(Boolean);

    if (editingId) {
      setItems((prev) =>
        prev.map((item) =>
          item.id === editingId
            ? {
                ...item,
                title: form.title.trim(),
                altTitle: form.altTitle.trim(),
                slug: form.slug.trim(),
                synopsis: form.synopsis.trim(),
                author: form.author.trim(),
                artist: form.artist.trim(),
                type: form.type,
                status: form.status,
                releaseYear: Number(form.releaseYear),
                genres,
                updatedAt: "Just now",
              }
            : item,
        ),
      );
      toast.success("Manga updated in preview state.");
    } else {
      const created: AdminManga = {
        id: `m-${Date.now()}`,
        title: form.title.trim(),
        altTitle: form.altTitle.trim(),
        slug: form.slug.trim(),
        synopsis: form.synopsis.trim(),
        author: form.author.trim(),
        artist: form.artist.trim(),
        type: form.type,
        status: form.status,
        releaseYear: Number(form.releaseYear),
        genres,
        coverUrl: initialAdminManga[0]?.coverUrl ?? "",
        chapterCount: 0,
        rating: 0,
        updatedAt: "Just now",
        latestChapterLabel: "No chapters yet",
      };
      setItems((prev) => [created, ...prev]);
      toast.success("Manga added to preview state.");
    }

    setBaseline(form);
    setEditorOpen(false);
  }

  const [unsavedOpen, setUnsavedOpen] = useState(false);

  function tryCloseEditor() {
    if (!dirty) {
      setEditorOpen(false);
      return;
    }
    setUnsavedOpen(true);
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Manga"
        description="Manage titles, metadata, covers, and publication status."
        actions={
          <Button type="button" className="min-h-11" onClick={openCreate}>
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            Add manga
          </Button>
        }
      />
      <p className="font-meta text-xs text-muted-foreground">
        {ADMIN_FIXTURE_NOTICE}
      </p>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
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
            placeholder="Search title, slug, author…"
            className="min-h-11 pl-9"
            aria-label="Search manga"
          />
        </div>
        <Select
          value={status}
          onValueChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        >
          <SelectTrigger className="min-h-11" aria-label="Filter by status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="ongoing">Ongoing</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="hiatus">Hiatus</SelectItem>
          </SelectContent>
        </Select>
        <Select
          value={type}
          onValueChange={(value) => {
            setType(value);
            setPage(1);
          }}
        >
          <SelectTrigger className="min-h-11" aria-label="Filter by type">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="manga">Manga</SelectItem>
            <SelectItem value="manhwa">Manhwa</SelectItem>
            <SelectItem value="manhua">Manhua</SelectItem>
          </SelectContent>
        </Select>
        <Select
          value={genre}
          onValueChange={(value) => {
            setGenre(value);
            setPage(1);
          }}
        >
          <SelectTrigger className="min-h-11" aria-label="Filter by genre">
            <SelectValue placeholder="Genre" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All genres</SelectItem>
            {GENRE_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-meta text-xs text-muted-foreground">
          {filtered.length} result{filtered.length === 1 ? "" : "s"}
        </p>
        <Select value={sort} onValueChange={setSort}>
          <SelectTrigger className="min-h-11 w-44" aria-label="Sort manga">
            <SelectValue placeholder="Sort" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="updated">Last updated</SelectItem>
            <SelectItem value="title">Title</SelectItem>
            <SelectItem value="chapters">Chapter count</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <AdminEmptyState
          icon={BookOpen}
          title="No manga match"
          description="Adjust filters or add a new title to the preview catalog."
          actionLabel="Add manga"
          onAction={openCreate}
        />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
            <table className="w-full min-w-[720px] text-left text-sm">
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
                {pageItems.map((manga) => (
                  <tr key={manga.id} className="bg-card">
                    <td className="px-4 py-3">
                      <img
                        src={manga.coverUrl}
                        alt=""
                        className="h-14 w-10 rounded object-cover"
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
                    <td className="px-4 py-3 capitalize">{manga.type}</td>
                    <td className="px-4 py-3">
                      <AdminStatusBadge label={manga.status} />
                    </td>
                    <td className="px-4 py-3 font-meta tabular-nums">
                      {manga.chapterCount}
                    </td>
                    <td className="px-4 py-3 font-meta tabular-nums">
                      {manga.rating ? manga.rating.toFixed(1) : "—"}
                    </td>
                    <td className="px-4 py-3 font-meta text-muted-foreground">
                      {manga.updatedAt}
                    </td>
                    <td className="px-4 py-3">
                      <RowActions
                        manga={manga}
                        onEdit={() => openEdit(manga)}
                        onDelete={() => setDeleteTarget(manga)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {pageItems.map((manga) => (
              <li
                key={manga.id}
                className="rounded-lg border border-border bg-card p-4"
              >
                <div className="flex gap-3">
                  <img
                    src={manga.coverUrl}
                    alt=""
                    className="h-20 w-14 rounded object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground">{manga.title}</p>
                    <p className="font-meta text-xs text-muted-foreground">
                      {manga.type} · {manga.chapterCount} ch · {manga.updatedAt}
                    </p>
                    <div className="mt-2">
                      <AdminStatusBadge label={manga.status} />
                    </div>
                  </div>
                  <RowActions
                    manga={manga}
                    onEdit={() => openEdit(manga)}
                    onDelete={() => setDeleteTarget(manga)}
                  />
                </div>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between gap-3">
            <p className="font-meta text-xs text-muted-foreground">
              Page {page} of {totalPages}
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
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display">
              {editingId ? "Edit manga" : "Add manga"}
            </DialogTitle>
            <DialogDescription>
              Preview-only form. Changes stay in local fixture state.
            </DialogDescription>
          </DialogHeader>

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
                  slug: prev.slug || slugify(value),
                }))
              }
            />
            <Field
              id="altTitle"
              label="Alternative title"
              value={form.altTitle}
              onChange={(value) =>
                setForm((prev) => ({ ...prev, altTitle: value }))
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
            <Field
              id="releaseYear"
              label="Release year"
              required
              error={errors.releaseYear}
              value={form.releaseYear}
              onChange={(value) =>
                setForm((prev) => ({ ...prev, releaseYear: value }))
              }
            />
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
              required
              error={errors.artist}
              value={form.artist}
              onChange={(value) =>
                setForm((prev) => ({ ...prev, artist: value }))
              }
            />
            <div className="space-y-2">
              <Label htmlFor="type">Type</Label>
              <Select
                value={form.type}
                onValueChange={(value) =>
                  setForm((prev) => ({ ...prev, type: value as MangaType }))
                }
              >
                <SelectTrigger id="type" className="min-h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="manga">Manga</SelectItem>
                  <SelectItem value="manhwa">Manhwa</SelectItem>
                  <SelectItem value="manhua">Manhua</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="status">Publication status</Label>
              <Select
                value={form.status}
                onValueChange={(value) =>
                  setForm((prev) => ({
                    ...prev,
                    status: value as MangaStatus,
                  }))
                }
              >
                <SelectTrigger id="status" className="min-h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="ongoing">Ongoing</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="hiatus">Hiatus</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="genres">Genres</Label>
              <Input
                id="genres"
                className="min-h-11"
                value={form.genres}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, genres: e.target.value }))
                }
                placeholder="Drama, Romance"
              />
              <p className="font-meta text-xs text-muted-foreground">
                Optional. Comma-separated.
              </p>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="synopsis">Synopsis</Label>
                <span className="font-meta text-xs text-muted-foreground">
                  {form.synopsis.length}/800
                </span>
              </div>
              <Textarea
                id="synopsis"
                value={form.synopsis}
                maxLength={800}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, synopsis: e.target.value }))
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
              <Label htmlFor="cover">Cover image</Label>
              <Input
                id="cover"
                type="file"
                accept="image/*"
                className="min-h-11"
              />
              <p className="font-meta text-xs text-muted-foreground">
                Preview only — uploads are not stored until R2 is connected.
              </p>
            </div>
          </div>

          <div className="rounded-md border border-border bg-surface p-3">
            <p className="font-meta text-xs uppercase tracking-wider text-muted-foreground">
              Preview
            </p>
            <p className="mt-1 font-display text-lg font-semibold">
              {form.title || "Untitled manga"}
            </p>
            <p className="font-meta text-xs text-muted-foreground">
              /{form.slug || "slug"} · {form.type} · {form.status}
            </p>
            <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">
              {form.synopsis || "Synopsis preview appears here."}
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={tryCloseEditor}
            >
              Cancel
            </Button>
            <Button type="button" className="min-h-11" onClick={saveManga}>
              Save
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
        description={`Deleting “${deleteTarget?.title ?? ""}” may also affect associated chapters and pages in a future backend. This preview only removes fixture state.`}
        confirmPhrase={deleteTarget?.title ?? ""}
        onConfirm={() => {
          if (!deleteTarget) return;
          setItems((prev) =>
            prev.filter((item) => item.id !== deleteTarget.id),
          );
          setDeleteTarget(null);
          toast.success("Manga removed from preview state.");
        }}
      />
    </div>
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
  onDelete,
}: {
  manga: AdminManga;
  onEdit: () => void;
  onDelete: () => void;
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
            View
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onEdit}>Edit</DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/admin/chapters">Manage chapters</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/admin/uploads">Replace cover</Link>
        </DropdownMenuItem>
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
