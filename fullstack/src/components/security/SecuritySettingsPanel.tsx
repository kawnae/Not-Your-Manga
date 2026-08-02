import { useEffect, useRef, useState } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { KeyRound, LogOut, Shield, Smartphone, Trash2 } from "lucide-react";

import { AdminConfirmDeleteDialog } from "@/components/admin/AdminConfirmDeleteDialog";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { signOut } from "@/lib/auth.functions";
import { deleteOwnAccount } from "@/lib/auth/account-deletion.functions";
import { invalidateRouteAccessCache } from "@/lib/auth/route-access-cache";
import {
  beginTotpEnrollment,
  cancelTotpEnrollment,
  getSecuritySettings,
  unenrollTotpFactor,
  verifyTotpFactor,
  challengeTotpFactor,
  type SecuritySettingsSnapshot,
} from "@/lib/auth/mfa.functions";
import { ACCOUNT_DELETE_CONFIRM_PHRASE } from "@/lib/auth/schemas";
import { cn } from "@/lib/utils";

export type SecuritySettingsLoadResult =
  | { ok: true; settings: SecuritySettingsSnapshot }
  | { ok: false; error: string };

type EnrollmentState = {
  factorId: string;
  qrCode: string;
  secret: string;
  friendlyName: string;
};

export function SecuritySettingsPanel({
  initialResult,
  enroll,
  onClearEnroll,
  showIntro = true,
  className,
}: {
  initialResult?: SecuritySettingsLoadResult | null;
  enroll?: string;
  onClearEnroll?: () => void | Promise<void>;
  showIntro?: boolean;
  className?: string;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [settings, setSettings] = useState<SecuritySettingsSnapshot | null>(
    initialResult?.ok ? initialResult.settings : null,
  );
  const [loadError, setLoadError] = useState<string | null>(
    initialResult && !initialResult.ok ? initialResult.error : null,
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
  const [deleteWarnOpen, setDeleteWarnOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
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

  useEffect(() => {
    // Loader-hydrated pages already have data; library tab mounts without it.
    if (initialResult != null) return;

    let cancelled = false;
    void (async () => {
      try {
        const result = await getSecuritySettings();
        if (cancelled) return;
        if (!result.ok) {
          setLoadError(result.error);
          return;
        }
        setLoadError(null);
        setSettings(result.settings);
      } catch {
        if (cancelled) return;
        setLoadError(
          "Could not load security settings. Please refresh and try again.",
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialResult]);

  async function clearEnrollFlag() {
    if (onClearEnroll) {
      await onClearEnroll();
      return;
    }
    await navigate({
      to: "/settings/security",
      search: { enroll: undefined },
      replace: true,
    });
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
      invalidateRouteAccessCache();
      await router.invalidate();
      if (enroll === "1") {
        await clearEnrollFlag();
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
        await clearEnrollFlag();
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
      invalidateRouteAccessCache();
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
      invalidateRouteAccessCache();
      await router.invalidate();
      await navigate({ to: "/" });
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function handleDeleteAccount() {
    if (pending) return;
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const result = await deleteOwnAccount({
        data: { confirmPhrase: ACCOUNT_DELETE_CONFIRM_PHRASE },
      });
      if (!result.ok) {
        setError(result.error);
        setDeleteConfirmOpen(false);
        setDeleteWarnOpen(false);
        return;
      }
      setDeleteConfirmOpen(false);
      setDeleteWarnOpen(false);
      queryClient.clear();
      invalidateRouteAccessCache();
      await router.invalidate();
      await navigate({ to: "/" });
    } catch {
      setError("Something went wrong. Please try again.");
      setDeleteConfirmOpen(false);
    } finally {
      setPending(false);
    }
  }

  const mfaEnabled = (settings?.verifiedFactors.length ?? 0) > 0;
  const pendingServerFactor = settings?.unverifiedFactors[0] ?? null;
  const adminFinalFactorLocked =
    Boolean(settings?.isAdmin) && (settings?.verifiedFactors.length ?? 0) <= 1;

  return (
    <div className={cn(className)}>
      {showIntro ? (
        <div>
          <p className="font-meta text-xs uppercase tracking-[0.2em] text-muted-foreground">
            Account
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">
            Security
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Manage multi-factor authentication and signed-in devices.
          </p>
        </div>
      ) : null}

      {loadError ? (
        <p
          className={cn(
            "text-sm text-destructive",
            showIntro ? "mt-8" : "mt-6",
          )}
          role="alert"
        >
          {loadError}
        </p>
      ) : null}

      {!settings && !loadError ? (
        <p
          className={cn(
            "text-sm text-muted-foreground",
            showIntro ? "mt-8" : "mt-6",
          )}
        >
          Loading security settings…
        </p>
      ) : null}

      {(error || notice) && (
        <p
          className={cn(
            "text-sm",
            showIntro ? "mt-6" : "mt-4",
            error ? "text-destructive" : "text-foreground",
          )}
          role={error ? "alert" : "status"}
        >
          {error ?? notice}
        </p>
      )}

      {settings ? (
        <div className={cn("space-y-6", showIntro ? "mt-8" : "mt-6")}>
          <section className="rounded-xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#262626] p-5 sm:p-6">
            <h3 className="text-lg font-semibold text-foreground">Account</h3>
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

          <section className="rounded-xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#262626] p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5">
                <Smartphone
                  className="h-5 w-5 text-foreground"
                  strokeWidth={1.5}
                />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-lg font-semibold text-foreground">
                  Authenticator apps
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Use a TOTP app for a second factor when signing in. To replace
                  a device, add a new authenticator first, then remove the old
                  one.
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
                      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 px-3 py-3"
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
                            className="inline-flex h-9 items-center justify-center rounded-md border border-black/10 dark:border-white/10 px-3 text-xs text-foreground transition hover:bg-neutral-100 disabled:opacity-60 dark:hover:bg-white/10"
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
                          className="inline-flex h-9 items-center justify-center rounded-md border border-black/10 dark:border-white/10 px-3 text-xs text-muted-foreground transition hover:bg-neutral-100 hover:text-foreground dark:hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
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
              <div className="mt-5 rounded-md border border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 p-4">
                <p className="text-sm text-foreground">
                  Pending enrollment
                  {pendingServerFactor.friendlyName
                    ? `: ${pendingServerFactor.friendlyName}`
                    : ""}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Finish setup from the QR screen if you still have it open, or
                  cancel this pending factor to start again. The setup secret is
                  not stored after you leave the page.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      void handleCancelEnrollment(pendingServerFactor.id);
                    }}
                    className="inline-flex h-9 items-center justify-center rounded-md border border-black/10 dark:border-white/10 px-3 text-xs text-foreground transition hover:bg-neutral-100 disabled:opacity-60 dark:hover:bg-white/10"
                  >
                    Cancel pending enrollment
                  </button>
                </div>
              </div>
            ) : null}

            {enrollment ? (
              <div className="mt-6 space-y-4 rounded-md border border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 p-4">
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
                    className="mx-auto h-48 w-48 rounded-md border border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 p-2"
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
                    className="h-11 w-full rounded-md border border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 px-3 font-meta text-sm tracking-wide text-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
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
                      className="h-11 w-full rounded-md border border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 px-3 font-meta text-sm tracking-[0.3em] text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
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
                      className="inline-flex h-10 items-center justify-center rounded-md border border-black/10 dark:border-white/10 px-4 text-sm text-foreground transition hover:bg-neutral-100 disabled:opacity-60 dark:hover:bg-white/10"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            ) : showNameForm ? (
              <form
                className="mt-5 space-y-3 rounded-md border border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 p-4"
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
                    className="h-11 w-full rounded-md border border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                  />
                  <p className="text-xs text-muted-foreground">
                    Leave blank to use a unique name such as “Authenticator 2”.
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
                    className="inline-flex h-10 items-center justify-center rounded-md border border-black/10 dark:border-white/10 px-4 text-sm text-foreground transition hover:bg-neutral-100 disabled:opacity-60 dark:hover:bg-white/10"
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
                className="mt-5 inline-flex h-10 items-center gap-2 rounded-md border border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 px-4 text-sm text-foreground transition hover:bg-neutral-100 disabled:opacity-60 dark:hover:bg-white/10"
              >
                <KeyRound className="h-4 w-4" strokeWidth={1.5} />
                {mfaEnabled ? "Add authenticator" : "Set up authenticator"}
              </button>
            )}
          </section>

          <section className="rounded-xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#262626] p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5">
                <LogOut className="h-5 w-5 text-foreground" strokeWidth={1.5} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-lg font-semibold text-foreground">
                  Signed-in devices
                </h3>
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
                  className="mt-4 inline-flex h-10 items-center gap-2 rounded-md border border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 px-4 text-sm text-foreground transition hover:bg-neutral-100 disabled:opacity-60 dark:hover:bg-white/10"
                >
                  <Shield className="h-4 w-4" strokeWidth={1.5} />
                  {pending ? "Signing out…" : "Sign out all devices"}
                </button>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-destructive/30 bg-white dark:border-destructive/40 dark:bg-[#262626] p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-destructive/25 bg-destructive/5">
                <Trash2
                  className="h-5 w-5 text-destructive"
                  strokeWidth={1.5}
                />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-lg font-semibold text-foreground">
                  Delete account
                </h3>
                {settings.isAdmin ? (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Administrator accounts cannot be deleted from this page. Use
                    account bans or an operations process instead.
                  </p>
                ) : (
                  <>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Permanently remove your account, profile, bookmarks,
                      ratings, reading progress, and comments. This cannot be
                      undone.
                    </p>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => {
                        setError(null);
                        setDeleteWarnOpen(true);
                      }}
                      className="mt-4 inline-flex h-10 items-center gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-4 text-sm font-medium text-destructive transition hover:bg-destructive/10 disabled:opacity-60"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                      Delete account
                    </button>
                  </>
                )}
              </div>
            </div>
          </section>
        </div>
      ) : null}

      <AlertDialog
        open={deleteWarnOpen}
        onOpenChange={(open) => {
          if (pending) return;
          setDeleteWarnOpen(open);
        }}
      >
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-semibold">
              Delete your account?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm text-muted-foreground">
                <p>This permanently removes:</p>
                <ul className="list-disc space-y-1 pl-5 text-left">
                  <li>Your profile and username</li>
                  <li>Bookmarks and reading progress</li>
                  <li>Ratings and comments</li>
                  <li>Signed-in sessions and authenticator factors</li>
                </ul>
                <p>
                  Catalogue titles and chapter media you uploaded as staff stay
                  on the site; your name is removed from attribution.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              className="min-h-11"
              onClick={() => {
                setDeleteWarnOpen(false);
                setDeleteConfirmOpen(true);
              }}
            >
              Continue
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AdminConfirmDeleteDialog
        open={deleteConfirmOpen}
        onOpenChange={(open) => {
          if (pending) return;
          setDeleteConfirmOpen(open);
        }}
        title="Confirm account deletion"
        description={`Type ${ACCOUNT_DELETE_CONFIRM_PHRASE} to permanently delete your account. This cannot be undone.`}
        confirmPhrase={ACCOUNT_DELETE_CONFIRM_PHRASE}
        confirmLabel="Delete account"
        pending={pending}
        onConfirm={() => {
          void handleDeleteAccount();
        }}
      />
    </div>
  );
}
