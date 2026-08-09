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

function versionedMediaUrl(url: string, revision: string): string {
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}v=${encodeURIComponent(revision)}`;
}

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
  const [avatarAvailable, setAvatarAvailable] = useState(false);
  const [avatarExpected, setAvatarExpected] = useState(true);
  const [avatarRevision, setAvatarRevision] = useState("initial");

  useEffect(() => {
    setThemePreference(readThemePreference());
  }, []);

  useEffect(() => {
    if (!avatarExpected) {
      setAvatarAvailable(false);
      return;
    }

    let active = true;
    const avatar = new Image();
    setAvatarAvailable(false);
    avatar.onload = () => {
      if (active) setAvatarAvailable(true);
    };
    avatar.onerror = () => {
      if (active) setAvatarAvailable(false);
    };
    avatar.src = versionedMediaUrl(user.avatarUrl, avatarRevision);

    return () => {
      active = false;
      avatar.onload = null;
      avatar.onerror = null;
    };
  }, [avatarExpected, avatarRevision, user.avatarUrl]);

  useEffect(() => {
    function onProfileMediaChanged(event: Event) {
      const detail = (event as CustomEvent).detail as
        { kind?: string; available?: boolean; revision?: string } | undefined;
      if (detail?.kind !== "avatar") return;
      setAvatarExpected(detail.available !== false);
      setAvatarRevision(detail.revision ?? String(Date.now()));
    }
    window.addEventListener("nym:profile-media-changed", onProfileMediaChanged);
    return () =>
      window.removeEventListener(
        "nym:profile-media-changed",
        onProfileMediaChanged,
      );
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
            "inline-flex size-9 cursor-pointer items-center justify-center rounded-full p-0 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 data-[state=open]:cursor-pointer [&_*]:pointer-events-none",
            className,
          )}
          aria-label="Open account menu"
        >
          <span
            aria-hidden
            className="relative grid size-7 place-items-center overflow-hidden rounded-full text-xs font-semibold text-primary-foreground outline outline-[1.5px] outline-offset-[2px] outline-[var(--nym-primary)]"
            style={{
              background:
                "linear-gradient(135deg, var(--primary), var(--accent))",
            }}
          >
            {user.initial}
            <span
              className={cn(
                "absolute inset-0 bg-cover bg-center",
                avatarAvailable ? "opacity-100" : "opacity-0",
              )}
              style={{
                backgroundImage: `url(${JSON.stringify(versionedMediaUrl(user.avatarUrl, avatarRevision))})`,
              }}
            />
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
