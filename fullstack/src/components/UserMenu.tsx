import {
  Link,
  useNavigate,
  useRouteContext,
  useRouter,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  ChevronDown,
  LogOut,
  Settings,
  Shield,
  UserRoundPen,
} from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/auth.functions";
import type { AuthUser } from "@/lib/auth";
import { cn } from "@/lib/utils";

export function UserMenu({
  user,
  className,
}: {
  user: AuthUser;
  className?: string;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const admin = useRouteContext({
    from: "__root__",
    select: (ctx) => ctx.routeAccess.admin,
  });

  async function handleSignOut() {
    await signOut({ data: { scope: "local" } });
    queryClient.clear();
    await router.invalidate();
    await navigate({ to: "/" });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex h-9 items-center gap-2 rounded-md border border-border bg-background px-2 pr-2.5 text-sm text-foreground transition hover:bg-surface",
            className,
          )}
          aria-label="Open account menu"
        >
          <span
            aria-hidden
            className="grid h-6 w-6 place-items-center rounded-full font-display text-[11px] font-semibold text-primary-foreground"
            style={{
              background:
                "linear-gradient(135deg, var(--primary), var(--accent))",
            }}
          >
            {user.initial}
          </span>
          <span className="hidden max-w-[8rem] truncate sm:inline">
            {user.displayName || user.username || "Reader"}
          </span>
          <ChevronDown
            className="h-3.5 w-3.5 text-muted-foreground"
            strokeWidth={1.5}
            aria-hidden
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate font-display text-sm font-semibold text-foreground">
            {user.displayName || user.username || "Reader"}
          </p>
          <p className="truncate font-meta text-xs text-muted-foreground">
            {user.username ? `@${user.username}` : user.email}
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link
            to="/library"
            search={{ tab: undefined }}
            className="cursor-pointer"
          >
            <BookOpen className="h-4 w-4" strokeWidth={1.5} />
            My Library
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link
            to="/library"
            search={{ tab: "edit-profile" }}
            className="cursor-pointer"
          >
            <UserRoundPen className="h-4 w-4" strokeWidth={1.5} />
            Edit Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link
            to="/settings/security"
            search={{ enroll: undefined }}
            className="cursor-pointer"
          >
            <Settings className="h-4 w-4" strokeWidth={1.5} />
            Security Settings
          </Link>
        </DropdownMenuItem>
        {admin ? (
          <DropdownMenuItem asChild>
            <Link to="/admin" className="cursor-pointer">
              <Shield className="h-4 w-4" strokeWidth={1.5} />
              Admin
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="cursor-pointer"
          onSelect={() => {
            void handleSignOut();
          }}
        >
          <LogOut className="h-4 w-4" strokeWidth={1.5} />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
