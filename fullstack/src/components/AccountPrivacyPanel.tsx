import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { CommunityStatusBanner } from "@/components/community/CommunityStatusBanner";
import { ContactMailto } from "@/components/legal/LegalPageShell";
import {
  deleteOwnAccount,
  downloadPersonalData,
  getAccountDeletionEligibility,
} from "@/features/privacy/privacy.functions";

export function AccountPrivacyPanel() {
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [eligibility, setEligibility] = useState<{
    isAdmin: boolean;
    hasPasswordIdentity: boolean;
    canSelfDelete: boolean;
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [pendingExport, setPendingExport] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await getAccountDeletionEligibility();
      if (cancelled) return;
      if (!result.ok) {
        setLoadError(result.error);
        return;
      }
      setEligibility({
        isAdmin: result.isAdmin,
        hasPasswordIdentity: result.hasPasswordIdentity,
        canSelfDelete: result.canSelfDelete,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function onExport() {
    if (pendingExport) return;
    setPendingExport(true);
    setExportError(null);
    setExportNotice(null);
    try {
      const result = await downloadPersonalData();
      if (!result.ok) {
        setExportError(result.error);
        return;
      }
      const blob = new Blob([JSON.stringify(result.export, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = result.filename;
      anchor.click();
      URL.revokeObjectURL(url);
      setExportNotice("Your data export downloaded.");
    } catch {
      setExportError("Could not prepare your data export. Please try again.");
    } finally {
      setPendingExport(false);
    }
  }

  async function onDelete(e: React.FormEvent) {
    e.preventDefault();
    if (pendingDelete || !eligibility?.canSelfDelete) return;
    if (confirmation !== "DELETE") {
      setDeleteError("Type DELETE to confirm account deletion.");
      return;
    }
    setPendingDelete(true);
    setDeleteError(null);
    try {
      const result = await deleteOwnAccount({
        data: {
          confirmation: "DELETE",
          password: eligibility.hasPasswordIdentity ? password : undefined,
        },
      });
      if (!result.ok) {
        setDeleteError(result.error);
        return;
      }
      await queryClient.clear();
      await router.invalidate();
      await navigate({ to: "/" });
    } catch {
      setDeleteError("Could not delete your account. Please try again later.");
    } finally {
      setPendingDelete(false);
    }
  }

  return (
    <section className="mt-10 space-y-8 rounded-xl border border-border bg-surface p-5 sm:p-6">
      <CommunityStatusBanner />
      <div>
        <h2 className="font-display text-xl font-semibold text-foreground">
          Privacy and your data
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Download a copy of your personal data, correct profile details, or
          delete your account. For information you cannot change here, contact{" "}
          <ContactMailto kind="privacy" />.
        </p>
        <p className="mt-3 text-sm">
          <Link
            to="/library"
            search={{ tab: "edit-profile" }}
            className="text-foreground underline-offset-4 hover:underline"
          >
            Edit profile
          </Link>
          <span className="text-muted-foreground"> · </span>
          <Link
            to="/privacy"
            className="text-foreground underline-offset-4 hover:underline"
          >
            Privacy Policy
          </Link>
        </p>
      </div>

      <div className="space-y-3">
        <h3 className="font-display text-base font-semibold text-foreground">
          Download my data
        </h3>
        <p className="text-sm text-muted-foreground">
          Exports your profile, ratings, bookmarks, reading progress, comments,
          and legal acceptance history. Secrets, tokens, and MFA data are never
          included. Recent sign-in may be required.
        </p>
        {exportError ? (
          <p className="text-sm text-destructive" role="alert">
            {exportError}
          </p>
        ) : null}
        {exportNotice ? (
          <p className="text-sm text-foreground" role="status">
            {exportNotice}
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => {
            void onExport();
          }}
          disabled={pendingExport}
          className="inline-flex h-11 items-center justify-center rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground transition hover:bg-surface disabled:opacity-60"
        >
          {pendingExport ? "Preparing…" : "Download my data"}
        </button>
      </div>

      <div className="space-y-3 border-t border-border pt-6">
        <h3 className="font-display text-base font-semibold text-foreground">
          Delete account
        </h3>
        {loadError ? (
          <p className="text-sm text-destructive" role="alert">
            {loadError}
          </p>
        ) : null}
        {eligibility?.isAdmin ? (
          <p className="text-sm text-muted-foreground" role="status">
            Administrator accounts cannot be deleted through this settings page.
            Use the separate controlled administrator process documented for
            operators.
          </p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              This permanently deletes your Auth account, profile, ratings,
              bookmarks, reading progress, and comments. Catalogue manga and
              chapter media created by administrators are retained. Type{" "}
              <strong className="text-foreground">DELETE</strong> to confirm.
              Sign in again first if prompted for recent authentication.
            </p>
            <form className="space-y-3" onSubmit={onDelete}>
              <div className="space-y-1.5">
                <label
                  htmlFor="delete-confirmation"
                  className="font-meta text-xs uppercase tracking-wider text-muted-foreground"
                >
                  Confirmation
                </label>
                <input
                  id="delete-confirmation"
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                  autoComplete="off"
                  className="h-11 w-full max-w-sm rounded-md border border-border bg-background px-3 text-sm"
                  placeholder="DELETE"
                />
              </div>
              {eligibility?.hasPasswordIdentity ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="delete-password"
                    className="font-meta text-xs uppercase tracking-wider text-muted-foreground"
                  >
                    Password
                  </label>
                  <input
                    id="delete-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    className="h-11 w-full max-w-sm rounded-md border border-border bg-background px-3 text-sm"
                  />
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  OAuth accounts must complete a recent provider sign-in before
                  deletion. Recovery codes are never requested.
                </p>
              )}
              {deleteError ? (
                <p className="text-sm text-destructive" role="alert">
                  {deleteError}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={
                  pendingDelete ||
                  confirmation !== "DELETE" ||
                  (eligibility?.hasPasswordIdentity && !password)
                }
                className="inline-flex h-11 items-center justify-center rounded-md bg-destructive px-4 text-sm font-medium text-destructive-foreground transition hover:opacity-90 disabled:opacity-60"
              >
                {pendingDelete ? "Deleting…" : "Delete my account"}
              </button>
            </form>
          </>
        )}
      </div>
    </section>
  );
}
