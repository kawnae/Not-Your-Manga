import type { AdminNavItem } from "./types";

export const ADMIN_NAV: AdminNavItem[] = [
  { to: "/admin", label: "Overview", icon: "overview" },
  { to: "/admin/manga", label: "Manga", icon: "manga" },
  { to: "/admin/chapters", label: "Chapters", icon: "chapters" },
  { to: "/admin/uploads", label: "Uploads", icon: "uploads" },
  { to: "/admin/comments", label: "Comments", icon: "comments" },
  { to: "/admin/users", label: "Users", icon: "users" },
  { to: "/admin/security", label: "Security", icon: "security" },
];

export const ADMIN_PAGE_TITLES: Record<string, string> = {
  "/admin": "Overview",
  "/admin/manga": "Manga",
  "/admin/chapters": "Chapters",
  "/admin/uploads": "Uploads",
  "/admin/comments": "Comments",
  "/admin/users": "Users",
  "/admin/security": "Security",
  "/admin/sign-in": "Sign in",
};
