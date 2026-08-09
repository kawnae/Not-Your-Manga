export type AdminNavItem = {
  to: "/admin" | "/admin/comments" | "/admin/users" | "/admin/security";
  label: string;
  icon: "overview" | "comments" | "users" | "security";
};

export const ADMIN_NAV: AdminNavItem[] = [
  { to: "/admin", label: "Overview", icon: "overview" },
  { to: "/admin/comments", label: "Comments", icon: "comments" },
  { to: "/admin/users", label: "Users", icon: "users" },
  { to: "/admin/security", label: "Security", icon: "security" },
];

export const ADMIN_PAGE_TITLES: Record<string, string> = {
  "/admin": "Overview",
  "/admin/comments": "Comments",
  "/admin/users": "Users",
  "/admin/security": "Security",
  "/admin/sign-in": "Sign in",
};
