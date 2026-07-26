import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { KeyRound, LogOut, Shield, Smartphone } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { AccountPrivacyPanel } from "@/components/AccountPrivacyPanel";
import { signOut } from "@/lib/auth.functions";
import {
  beginTotpEnrollment,
  cancelTotpEnrollment,
  getSecuritySettings,
  unenrollTotpFactor,
  verifyTotpFactor,
  challengeTotpFactor,
  type SecuritySettingsSnapshot,
} from "@/lib/auth/mfa.functions";

export const Route = createFileRoute("/_authenticated/settings/security")({
  ssr: true,
  validateSearch: (search: Record<string, unknown>) => ({
    enroll: typeof search.enroll === "string" ? search.enroll : undefined,
  }),
  loader: async () => {
    const result = await getSecuritySettings();
    return result;
  },
  head: () => ({
    meta: [
      { title: "Security settings — NotYourManga" },
      {
        name: "description",
        content:
          "Manage password, multi-factor authentication, and signed-in devices.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: SecuritySettingsPage,
});

type EnrollmentState = {
  factorId: string;
  qrCode: string;
  secret: string;
  friendlyName: string;
};

function SecuritySettingsPage() {
  const loaderData = Route.useLoaderData();
  const { enroll } = Route.useSearch();
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [settings, setSettings] = useState<SecuritySettingsSnapshot | null>(
    loaderData.ok ? loaderData.settings : null,
  );
  const [loadError, setLoadError] = useState<string | null>(
    loaderData.ok ? null : loaderData.error,
  );
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [enrollment, setEnrollment] = useState<EnrollmentState | null>(null);
  const [enrollCode, setEnrollCode] = useState("");
  const [deviceName, setDeviceName] = useState("");
  const [showNameForm, setShowNameForm] = useState(false);
  const [confirmUnenrollId, setConfirmUnenrollId] = useState<string | null>(
    null,
  );
  const enrollStartedRef = useRef(false);

  async function refreshSettings() {
    const result = await getSecuritySettings();
    if (!result.ok) {
      setLoadError(result.error);
      return;
    }
    setLoadError(null);
    setSettings(result.settings);
  }

  async function startEnrollment(friendlyName?: string) {
    if (pending) return;
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const result = await beginTotpEnrollment({
        data: {
          friendlyName: friendlyName?.trim() || undefined,
        },
      });
      if (!result.ok) {
        setError(result.error);
        enrollStartedRef.current = false;
        if (result.code === "PENDING_ENROLLMENT") {
          await refreshSettings();
        }
        return;
      }
      setEnrollment({
        factorId: result.factorId,
        qrCode: result.qrCode,
        secret: result.secret,
        friendlyName: result.friendlyName,
      });
      setEnrollCode("");
      setShowNameForm(false);
      setDeviceName("");
    } catch {
      setError("Something went wrong. Please try again.");
      enrollStartedRef.current = false;
    } finally {
      setPending(false);
    }
  }

  useEffect(() => {
    if (enroll !== "1" || enrollment || enrollStartedRef.current) return;
    if ((settings?.unverifiedFactors.length ?? 0) > 0) return;
    enrollStartedRef.current = true;

    let cancelled = false;
    void (async () => {
      setPending(true);
      setError(null);
      setNotice(null);
      try {
        const result = await beginTotpEnrollment({
          data: {},
        });
        if (cancelled) return;
        if (!result.ok) {
          setError(result.error);
          enrollStartedRef.current = false;
          if (result.code === "PENDING_ENROLLMENT") {
            await refreshSettings();
          }
          return;
        }
        setEnrollment({
          factorId: result.factorId,
          qrCode: result.qrCode,
          secret: result.secret,
          friendlyName: result.friendlyName,
        });
        setEnrollCode("");
      } catch {
        if (!cancelled) {
          setError("Something went wrong. Please try again.");
          enrollStartedRef.current = false;
        }
      } finally {
        if (!cancelled) setPending(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // Intentionally only react to enroll flag / pending enrollment presence.
  }, [enroll, enrollment, settings?.unverifiedFactors.length]);

  async function handleVerifyEnrollment(e: React.FormEvent) {
    e.preventDefault();
    if (!enrollment || pending) return;

    const code = enrollCode.trim();
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit authenticator code.");
      return;
    }

    setPending(true);
    setError(null);
    try {
      const challenge = await challengeTotpFactor({
        data: { factorId: enrollment.factorId },
      });
      if (!challenge.ok) {
        // Enrollment verify uses the unverified factor — challenge ownership
        // check allows verified only. Use verify path: challenge for unverified
        // may fail. Fall through: Supabase verify after challenge; for enroll
        // we need challenge on the unverified factor.
        setError(challenge.error);
        return;
      }

      const verified = await verifyTotpFactor({
        data: {
          factorId: enrollment.factorId,
          challengeId: challenge.challengeId,
          code,
        },
      });
      if (!verified.ok) {
        setError(verified.error);
        return;
      }

      setEnrollment(null);
      setEnrollCode("");
      setNotice(
        "Authenticator enrolled. If this replaces an old device, you can remove the old authenticator now.",
      );
      await refreshSettings();
      await router.invalidate();
      if (enroll === "1") {
        await navigate({
          to: "/settings/security",
          search: { enroll: undefined },
          replace: true,
        });
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function handleCancelEnrollment(factorId?: string) {
    const id = factorId ?? enrollment?.factorId;
    if (!id || pending) return;
    setPending(true);
    setError(null);
    try {
      const result = await cancelTotpEnrollment({
        data: { factorId: id },
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setEnrollment(null);
      setEnrollCode("");
      enrollStartedRef.current = false;
      setNotice("Pending enrollment cancelled.");
      await refreshSettings();
      if (enroll === "1") {
        await navigate({
          to: "/settings/security",
          search: { enroll: undefined },
          replace: true,
        });
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function handleUnenroll(factorId: string) {
    if (pending) return;
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const result = await unenrollTotpFactor({
        data: { factorId },
      });
      if (!result.ok) {
        setError(result.error);
        setConfirmUnenrollId(null);
        return;
      }
      setConfirmUnenrollId(null);
      setNotice("Authenticator removed.");
      await refreshSettings();
      await router.invalidate();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function handleSignOutAllDevices() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const result = await signOut({ data: { scope: "global" } });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      queryClient.clear();
      await router.invalidate();
      await navigate({ to: "/" });
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const mfaEnabled = (settings?.verifiedFactors.length ?? 0) > 0;
  const pendingServerFactor = settings?.unverifiedFactors[0] ?? null;
  const adminFinalFactorLocked =
    Boolean(settings?.isAdmin) && (settings?.verifiedFactors.length ?? 0) <= 1;

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div>
          <p className="font-meta text-xs uppercase tracking-[0.2em] text-muted-foreground">
            Account
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Security
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Manage multi-factor authentication and signed-in devices.
          </p>
        </div>

        {loadError ? (
          <p className="mt-8 text-sm text-destructive" role="alert">
            {loadError}
          </p>
        ) : null}

        {(error || notice) && (
          <p
            className={`mt-6 text-sm ${error ? "text-destructive" : "text-foreground"}`}
            role={error ? "alert" : "status"}
          >
            {error ?? notice}
          </p>
        )}

        {settings ? (
          <div className="mt-8 space-y-6">
            <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
              <h2 className="font-display text-lg font-semibold text-foreground">
                Account
              </h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div>
                  <dt className="font-meta text-xs uppercase tracking-wider text-muted-foreground">
                    Email
                  </dt>
                  <dd className="mt-1 text-foreground">
                    {settings.email || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="font-meta text-xs uppercase tracking-wider text-muted-foreground">
                    Sign-in providers
                  </dt>
                  <dd className="mt-1 text-foreground">
                    {settings.providers.length > 0
                      ? settings.providers.join(", ")
                      : "email"}
                  </dd>
                </div>
                <div>
                  <dt className="font-meta text-xs uppercase tracking-wider text-muted-foreground">
                    MFA status
                  </dt>
                  <dd className="mt-1 text-foreground">
                    {mfaEnabled
                      ? `Enabled · ${settings.currentLevel ?? "aal1"} · ${settings.verifiedFactors.length} authenticator${settings.verifiedFactors.length === 1 ? "" : "s"}`
                      : "Not enrolled"}
                    {settings.isAdmin ? " · Admin accounts require MFA" : ""}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-border bg-background">
                  <Smartphone
                    className="h-5 w-5 text-foreground"
                    strokeWidth={1.5}
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-lg font-semibold text-foreground">
                    Authenticator apps
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Use a TOTP app for a second factor when signing in. To
                    replace a device, add a new authenticator first, then remove
                    the old one.
                  </p>
                </div>
              </div>

              {settings.verifiedFactors.length > 0 ? (
                <ul className="mt-5 space-y-3">
                  {settings.verifiedFactors.map((factor) => {
                    const isOnlyAdminFactor =
                      settings.isAdmin && settings.verifiedFactors.length <= 1;
                    return (
                      <li
                        key={factor.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {factor.friendlyName || "Authenticator"}
                          </p>
                          <p className="font-meta text-xs text-muted-foreground">
                            Verified
                            {isOnlyAdminFactor
                              ? " · Add a replacement before removing"
                              : ""}
                          </p>
                        </div>
                        {confirmUnenrollId === factor.id ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => {
                                void handleUnenroll(factor.id);
                              }}
                              className="inline-flex h-9 items-center justify-center rounded-md bg-destructive px-3 text-xs font-medium text-destructive-foreground transition hover:opacity-90 disabled:opacity-60"
                            >
                              Confirm remove
                            </button>
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => setConfirmUnenrollId(null)}
                              className="inline-flex h-9 items-center justify-center rounded-md border border-border px-3 text-xs text-foreground transition hover:bg-surface disabled:opacity-60"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={pending || isOnlyAdminFactor}
                            title={
                              isOnlyAdminFactor
                                ? "Enroll a replacement authenticator before removing this one."
                                : undefined
                            }
                            onClick={() => setConfirmUnenrollId(factor.id)}
                            className="inline-flex h-9 items-center justify-center rounded-md border border-border px-3 text-xs text-muted-foreground transition hover:bg-surface hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Remove
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-5 text-sm text-muted-foreground">
                  No verified authenticator yet.
                </p>
              )}

              {adminFinalFactorLocked ? (
                <p className="mt-3 text-xs text-muted-foreground">
                  Administrators cannot remove their final authenticator. Add a
                  second device, verify it, then remove the old one.
                </p>
              ) : null}

              {pendingServerFactor && !enrollment ? (
                <div className="mt-5 rounded-md border border-border bg-background p-4">
                  <p className="text-sm text-foreground">
                    Pending enrollment
                    {pendingServerFactor.friendlyName
                      ? `: ${pendingServerFactor.friendlyName}`
                      : ""}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Finish setup from the QR screen if you still have it open,
                    or cancel this pending factor to start again. The setup
                    secret is not stored after you leave the page.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => {
                        void handleCancelEnrollment(pendingServerFactor.id);
                      }}
                      className="inline-flex h-9 items-center justify-center rounded-md border border-border px-3 text-xs text-foreground transition hover:bg-surface disabled:opacity-60"
                    >
                      Cancel pending enrollment
                    </button>
                  </div>
                </div>
              ) : null}

              {enrollment ? (
                <div className="mt-6 space-y-4 rounded-md border border-border bg-background p-4">
                  <p className="text-sm font-medium text-foreground">
                    {enrollment.friendlyName}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Scan this QR code with your authenticator app, or enter the
                    secret manually.
                  </p>
                  {enrollment.qrCode ? (
                    <img
                      src={enrollment.qrCode}
                      alt="Authenticator QR code"
                      className="mx-auto h-48 w-48 rounded-md border border-border bg-white p-2"
                    />
                  ) : null}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="totp-secret"
                      className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
                    >
                      Manual setup secret
                    </label>
                    <input
                      id="totp-secret"
                      type="text"
                      readOnly
                      value={enrollment.secret}
                      className="h-11 w-full rounded-md border border-border bg-surface px-3 font-meta text-sm tracking-wide text-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                      aria-describedby="totp-secret-hint"
                    />
                    <p
                      id="totp-secret-hint"
                      className="text-xs text-muted-foreground"
                    >
                      Keep this secret private. It will disappear after
                      verification or cancellation.
                    </p>
                  </div>
                  <form className="space-y-3" onSubmit={handleVerifyEnrollment}>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="enroll-otp"
                        className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
                      >
                        Verification code
                      </label>
                      <input
                        id="enroll-otp"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={enrollCode}
                        onChange={(e) =>
                          setEnrollCode(
                            e.target.value.replace(/\D/g, "").slice(0, 6),
                          )
                        }
                        placeholder="000000"
                        required
                        className="h-11 w-full rounded-md border border-border bg-surface px-3 font-meta text-sm tracking-[0.3em] text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        disabled={pending || enrollCode.length !== 6}
                        className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
                      >
                        {pending ? "Verifying…" : "Verify and enable"}
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => {
                          void handleCancelEnrollment();
                        }}
                        className="inline-flex h-10 items-center justify-center rounded-md border border-border px-4 text-sm text-foreground transition hover:bg-surface disabled:opacity-60"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                </div>
              ) : showNameForm ? (
                <form
                  className="mt-5 space-y-3 rounded-md border border-border bg-background p-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void startEnrollment(deviceName);
                  }}
                >
                  <div className="space-y-1.5">
                    <label
                      htmlFor="device-name"
                      className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
                    >
                      Device name (optional)
                    </label>
                    <input
                      id="device-name"
                      type="text"
                      maxLength={64}
                      value={deviceName}
                      onChange={(e) => setDeviceName(e.target.value)}
                      placeholder="iPhone Authenticator"
                      className="h-11 w-full rounded-md border border-border bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                    />
                    <p className="text-xs text-muted-foreground">
                      Leave blank to use a unique name such as “Authenticator
                      2”.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={pending || Boolean(pendingServerFactor)}
                      className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
                    >
                      {pending ? "Starting…" : "Continue"}
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => {
                        setShowNameForm(false);
                        setDeviceName("");
                      }}
                      className="inline-flex h-10 items-center justify-center rounded-md border border-border px-4 text-sm text-foreground transition hover:bg-surface disabled:opacity-60"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  disabled={pending || Boolean(pendingServerFactor)}
                  onClick={() => setShowNameForm(true)}
                  className="mt-5 inline-flex h-10 items-center gap-2 rounded-md border border-border bg-background px-4 text-sm text-foreground transition hover:bg-surface disabled:opacity-60"
                >
                  <KeyRound className="h-4 w-4" strokeWidth={1.5} />
                  {mfaEnabled ? "Add authenticator" : "Set up authenticator"}
                </button>
              )}
            </section>

            <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-border bg-background">
                  <LogOut
                    className="h-5 w-5 text-foreground"
                    strokeWidth={1.5}
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-lg font-semibold text-foreground">
                    Signed-in devices
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Ordinary sign-out only ends this device&apos;s session. Use
                    the button below to sign out everywhere.
                  </p>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      void handleSignOutAllDevices();
                    }}
                    className="mt-4 inline-flex h-10 items-center gap-2 rounded-md border border-border bg-background px-4 text-sm text-foreground transition hover:bg-surface disabled:opacity-60"
                  >
                    <Shield className="h-4 w-4" strokeWidth={1.5} />
                    {pending ? "Signing out…" : "Sign out all devices"}
                  </button>
                </div>
              </div>
            </section>

            <AccountPrivacyPanel />
          </div>
        ) : null}
      </main>
    </div>
  );
}
