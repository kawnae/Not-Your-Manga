import { createFileRoute, Link } from "@tanstack/react-router";
import { AnimatePresence } from "motion/react";
import { ShieldCheck, UserRoundPen, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { SecuritySettingsPanel } from "@/components/security/SecuritySettingsPanel";
import { SiteHeader } from "@/components/SiteHeader";
import { ProfileSettingsPanel } from "@/components/settings/ProfileSettingsPanel";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { getSecuritySettings } from "@/lib/auth/mfa.functions";
import { cn } from "@/lib/utils";

type SettingsTab = "profile" | "security";

const SETTINGS_TABS: ReadonlyArray<{
  id: SettingsTab;
  label: string;
  Icon: LucideIcon;
}> = [
  { id: "profile", label: "Edit Profile", Icon: UserRoundPen },
  { id: "security", label: "Security", Icon: ShieldCheck },
];

function parseSettingsTab(value: unknown): SettingsTab {
  return value === "security" ? "security" : "profile";
}

export const Route = createFileRoute("/_authenticated/settings/")({
  ssr: true,
  staleTime: 30_000,
  loaderDeps: () => ({}),
  validateSearch: (search: Record<string, unknown>) => ({
    tab:
      search.tab === undefined || search.tab === null || search.tab === ""
        ? undefined
        : parseSettingsTab(search.tab),
    enroll: typeof search.enroll === "string" ? search.enroll : undefined,
  }),
  loader: async () => getSecuritySettings(),
  head: ({ match }) => {
    const security = parseSettingsTab(match.search.tab) === "security";
    return {
      meta: [
        {
          title: security
            ? "Security settings — NotYourManga"
            : "Edit profile — NotYourManga",
        },
        {
          name: "description",
          content: security
            ? "Manage password, multi-factor authentication, and signed-in devices."
            : "Manage your NotYourManga profile and account identity.",
        },
        { name: "robots", content: "noindex, nofollow" },
      ],
    };
  },
  component: SettingsPage,
});

function SettingsPage() {
  const initialSecurity = Route.useLoaderData();
  const { tab: searchTabValue, enroll } = Route.useSearch();
  const searchTab = parseSettingsTab(searchTabValue);
  const navigate = Route.useNavigate();
  const [tab, setTab] = useState(searchTab);

  useEffect(() => {
    setTab(searchTab);
  }, [searchTab]);

  function selectTab(next: SettingsTab) {
    if (next === tab) return;
    setTab(next);
    void navigate({
      search: { tab: next, enroll: undefined },
      replace: true,
    });
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader />
      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8"
      >
        <div className="grid gap-8 lg:grid-cols-[minmax(11rem,13.5rem)_minmax(0,1fr)] lg:gap-0">
          <div className="border-b border-panel-border pb-6 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-8">
            <nav
              aria-label="Account settings"
              className="lg:sticky lg:top-[calc(var(--site-header-height)+2.5rem)] lg:self-start"
            >
              <ul className="flex flex-col gap-0.5 sm:max-lg:grid sm:max-lg:grid-cols-2 sm:max-lg:gap-2">
                {SETTINGS_TABS.map(({ id, label, Icon }) => {
                  const active = id === tab;
                  return (
                    <li key={id}>
                      <Link
                        to="/settings"
                        search={{ tab: id, enroll: undefined }}
                        replace
                        onClick={(event) => {
                          event.preventDefault();
                          selectTab(id);
                        }}
                        data-active={active ? "true" : undefined}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "nym-info-nav-link group relative flex min-h-11 items-center overflow-hidden px-3 py-2.5 text-sm font-medium",
                          active
                            ? "font-bold text-foreground"
                            : "text-muted-foreground hover:font-bold hover:text-foreground",
                        )}
                      >
                        <span
                          aria-hidden
                          className="nym-info-nav-link__underline absolute inset-x-0 bottom-0 h-0.5 bg-primary"
                        />
                        <span
                          aria-hidden
                          className="nym-info-nav-link__icon relative z-10"
                        >
                          <Icon
                            className="nym-info-nav-link__icon-glyph"
                            strokeWidth={1.75}
                          />
                        </span>
                        <span className="relative z-10">{label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>

          <div className="min-w-0 lg:pl-10 xl:pl-12">
            <AnimatePresence mode="wait" initial={false}>
              {tab === "profile" ? (
                <SettingsSection
                  key="profile"
                  title="Edit profile"
                  description="Manage the profile details shown across your library and community activity."
                >
                  <ProfileSettingsPanel />
                </SettingsSection>
              ) : (
                <SettingsSection
                  key="security"
                  title="Security"
                  description="Manage your password, multi-factor authentication, and signed-in devices."
                >
                  <SecuritySettingsPanel
                    initialResult={initialSecurity}
                    enroll={enroll}
                    onClearEnroll={() =>
                      navigate({
                        search: { tab: "security", enroll: undefined },
                        replace: true,
                      })
                    }
                  />
                </SettingsSection>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>
    </div>
  );
}
