import { useQueryClient } from "@tanstack/react-query";
import {
  Link,
  useNavigate,
  useRouteContext,
  useRouter,
} from "@tanstack/react-router";
import {
  History,
  LibraryBig,
  Monitor,
  Moon,
  Settings,
  Shield,
  Sun,
  UserRound,
} from "lucide-react";
import { useEffect, useState, type ComponentType } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AuthUser } from "@/lib/auth";
import { signOut } from "@/lib/auth.functions";
import { invalidateRouteAccessCache } from "@/lib/auth/route-access-cache";
import {
  readThemePreference,
  setThemePreferenceWithTransition,
  type ThemePreference,
} from "@/lib/theme";
import { cn } from "@/lib/utils";

const THEME_CHOICES: ReadonlyArray<{
  value: ThemePreference;
  label: string;
  Icon: ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
];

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
  const [themePreference, setThemePreference] =
    useState<ThemePreference>("system");

  useEffect(() => {
    setThemePreference(readThemePreference());
  }, []);

  function chooseTheme(preference: ThemePreference) {
    setThemePreference(preference);
    setThemePreferenceWithTransition(preference);
  }

  async function handleSignOut() {
    await signOut({ data: { scope: "local" } });
    queryClient.clear();
    invalidateRouteAccessCache();
    await router.invalidate();
    await navigate({ to: "/" });
  }

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex size-7 cursor-pointer items-center justify-center rounded-full p-0 text-foreground outline outline-[1.5px] outline-offset-[2px] outline-[var(--nym-primary)] focus-visible:outline-[1.5px] focus-visible:outline-offset-[2px] focus-visible:outline-[var(--nym-primary)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 data-[state=open]:cursor-pointer",
            className,
          )}
          aria-label="Open account menu"
        >
          <span
            aria-hidden
            className="grid size-full place-items-center rounded-full text-xs font-semibold text-primary-foreground"
            style={{
              background:
                "linear-gradient(135deg, var(--primary), var(--accent))",
            }}
          >
            {user.initial}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={12}
        className="flex w-60 flex-col gap-0.5 rounded-xl border border-panel-border bg-panel p-1.5 text-[13px] text-foreground shadow-[0_10px_40px_rgba(0,0,0,0.10)] dark:shadow-[0_10px_40px_rgba(0,0,0,0.45)]"
      >
        <div className="min-w-0 px-2 py-2">
          <p className="truncate text-sm font-semibold text-foreground">
            {user.username ?? "Account"}
          </p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {user.email}
          </p>
        </div>
        <DropdownMenuSeparator className="mx-1 bg-panel-hover" />

        <DropdownMenuItem
          asChild
          className="cursor-pointer rounded-md px-2 py-2 text-[13px] focus:bg-panel-hover focus:text-foreground [&>svg]:size-3.5"
        >
          <Link to="/library" search={{ tab: "summary" }}>
            <UserRound strokeWidth={1.5} />
            Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          asChild
          className="cursor-pointer rounded-md px-2 py-2 text-[13px] focus:bg-panel-hover focus:text-foreground [&>svg]:size-3.5"
        >
          <Link to="/library" search={{ tab: "list" }}>
            <LibraryBig strokeWidth={1.5} />
            My List
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          asChild
          className="cursor-pointer rounded-md px-2 py-2 text-[13px] focus:bg-panel-hover focus:text-foreground [&>svg]:size-3.5"
        >
          <Link to="/library" search={{ tab: "history" }}>
            <History strokeWidth={1.5} />
            Read History
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          asChild
          className="cursor-pointer rounded-md px-2 py-2 text-[13px] focus:bg-panel-hover focus:text-foreground [&>svg]:size-3.5"
        >
          <Link to="/settings" search={{ tab: undefined, enroll: undefined }}>
            <Settings strokeWidth={1.5} />
            Settings
          </Link>
        </DropdownMenuItem>
        {admin ? (
          <DropdownMenuItem
            asChild
            className="cursor-pointer rounded-md px-2 py-2 text-[13px] focus:bg-panel-hover focus:text-foreground [&>svg]:size-3.5"
          >
            <Link to="/admin">
              <Shield strokeWidth={1.5} />
              Admin
            </Link>
          </DropdownMenuItem>
        ) : null}

        <DropdownMenuSeparator className="mx-1 bg-panel-hover" />
        <div className="flex items-center justify-between gap-2 px-1 py-0.5">
          <div
            className="flex items-center gap-0.5"
            role="group"
            aria-label="Color theme"
          >
            {THEME_CHOICES.map(({ value, label, Icon }) => {
              const active = themePreference === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-label={`Use ${label.toLowerCase()} theme`}
                  aria-pressed={active}
                  title={label}
                  onClick={() => chooseTheme(value)}
                  className={cn(
                    "grid size-7 cursor-pointer place-items-center rounded text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active && "bg-panel-hover text-foreground",
                  )}
                >
                  <Icon className="size-3.5" strokeWidth={1.5} />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="cursor-pointer rounded-md px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-panel-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Sign out
          </button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
