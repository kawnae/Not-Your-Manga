import {
  Link,
  useNavigate,
  useRouteContext,
  useRouter,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpen, LogOut, Settings, Shield, UserRoundPen } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/auth.functions";
import type { AuthUser } from "@/lib/auth";
import { invalidateRouteAccessCache } from "@/lib/auth/route-access-cache";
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
        className="flex w-52 flex-col gap-0.5 rounded-xl border border-black/10 bg-white p-1.5 text-[13px] text-neutral-900 shadow-[0_10px_40px_rgba(0,0,0,0.10)] dark:border-white/10 dark:bg-[#262626] dark:text-neutral-100 dark:shadow-[0_10px_40px_rgba(0,0,0,0.45)]"
      >
        <DropdownMenuItem
          asChild
          className="cursor-pointer rounded-md px-2 py-2 text-[13px] focus:bg-neutral-100 focus:text-neutral-900 dark:focus:bg-white/10 dark:focus:text-neutral-100 [&>svg]:size-3.5"
        >
          <Link to="/library" search={{ tab: undefined }}>
            <BookOpen strokeWidth={1.5} />
            My Library
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          asChild
          className="cursor-pointer rounded-md px-2 py-2 text-[13px] focus:bg-neutral-100 focus:text-neutral-900 dark:focus:bg-white/10 dark:focus:text-neutral-100 [&>svg]:size-3.5"
        >
          <Link to="/library" search={{ tab: "edit-profile" }}>
            <UserRoundPen strokeWidth={1.5} />
            Edit Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          asChild
          className="cursor-pointer rounded-md px-2 py-2 text-[13px] focus:bg-neutral-100 focus:text-neutral-900 dark:focus:bg-white/10 dark:focus:text-neutral-100 [&>svg]:size-3.5"
        >
          {admin ? (
            <Link to="/admin/security" search={{ enroll: undefined }}>
              <Settings strokeWidth={1.5} />
              Security Settings
            </Link>
          ) : (
            <Link to="/library" search={{ tab: "security" }}>
              <Settings strokeWidth={1.5} />
              Security Settings
            </Link>
          )}
        </DropdownMenuItem>
        {admin ? (
          <DropdownMenuItem
            asChild
            className="cursor-pointer rounded-md px-2 py-2 text-[13px] focus:bg-neutral-100 focus:text-neutral-900 dark:focus:bg-white/10 dark:focus:text-neutral-100 [&>svg]:size-3.5"
          >
            <Link to="/admin">
              <Shield strokeWidth={1.5} />
              Admin
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator className="mx-1 bg-neutral-200 dark:bg-white/10" />
        <DropdownMenuItem
          className="cursor-pointer rounded-md px-2 py-2 text-[13px] focus:bg-neutral-100 focus:text-neutral-900 dark:focus:bg-white/10 dark:focus:text-neutral-100 [&>svg]:size-3.5"
          onSelect={() => {
            void handleSignOut();
          }}
        >
          <LogOut strokeWidth={1.5} />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
