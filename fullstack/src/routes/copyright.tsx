import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import {
  ContactMailto,
  LegalPageShell,
  LegalSection,
  OwnerReviewNotice,
} from "@/components/legal/LegalPageShell";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { submitCopyrightComplaint } from "@/features/privacy/privacy.functions";
import { getPublicTurnstileSiteKey } from "@/lib/security/turnstile-public";

export const Route = createFileRoute("/copyright")({
  component: CopyrightPage,
  head: () => ({
    meta: [
      { title: "Copyright complaints — NotYourManga" },
      {
        name: "description",
        content:
          "How to report alleged copyright infringement on NotYourManga.",
      },
    ],
  }),
});

function CopyrightPage() {
  const turnstileSiteKey = getPublicTurnstileSiteKey();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [goodFaith, setGoodFaith] = useState(false);
  const [authority, setAuthority] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    if (!turnstileToken) {
      setError("Please complete the verification challenge.");
      return;
    }
    if (!goodFaith || !authority) {
      setError("Confirm both statements before submitting.");
      return;
    }
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    try {
      const result = await submitCopyrightComplaint({
        data: {
          complainantName: String(form.get("complainantName") ?? ""),
          contactEmail: String(form.get("contactEmail") ?? ""),
          copyrightedWork: String(form.get("copyrightedWork") ?? ""),
          infringingMaterial: String(form.get("infringingMaterial") ?? ""),
          materialUrl: String(form.get("materialUrl") ?? ""),
          goodFaithStatement: true,
          authorityStatement: true,
          turnstileToken,
          turnstileAction: "copyright_complaint",
        },
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDone(true);
      e.currentTarget.reset();
      setGoodFaith(false);
      setAuthority(false);
    } catch {
      setError("Could not submit your report. Please try again later.");
    } finally {
      setPending(false);
      setTurnstileToken(null);
      setTurnstileReset((value) => value + 1);
    }
  }

  return (
    <LegalPageShell
      title="Copyright complaints"
      description="Use this process to report alleged copyright infringement. Submissions are reviewed manually — content is not deleted automatically."
    >
      <OwnerReviewNotice>
        <p>
          This workflow is operational readiness only. It does not claim DMCA
          safe-harbour status or any other statutory safe harbour.
        </p>
        <p>
          Copyright email: <ContactMailto kind="copyright" />
        </p>
      </OwnerReviewNotice>

      <LegalSection title="Review process">
        <p>
          Operators review submissions, verify the report is complete, and
          decide whether catalogue content should be restricted or removed.
          Internal steps are documented in{" "}
          <code>docs/copyright-takedown.md</code>.
        </p>
        <p>
          You may also email <ContactMailto kind="copyright" /> if the form is
          unavailable.
        </p>
      </LegalSection>

      {done ? (
        <p
          className="rounded-md border border-border bg-surface px-4 py-3 text-sm text-foreground"
          role="status"
        >
          Your report was received. If we need more information we may contact
          the email address you provided.
        </p>
      ) : null}

      <form className="space-y-5" onSubmit={onSubmit} noValidate>
        <Field
          label="Your name"
          name="complainantName"
          required
          maxLength={120}
        />
        <Field
          label="Contact email"
          name="contactEmail"
          type="email"
          required
          maxLength={254}
        />
        <TextArea
          label="Copyrighted work"
          name="copyrightedWork"
          required
          maxLength={2000}
          hint="Identify the work you own or are authorised to represent."
        />
        <TextArea
          label="Allegedly infringing material"
          name="infringingMaterial"
          required
          maxLength={2000}
        />
        <Field
          label="Relevant URL"
          name="materialUrl"
          type="url"
          required
          maxLength={2048}
          hint="Link to the manga, chapter, or page on this service."
        />

        <label className="flex items-start gap-2.5 text-sm text-muted-foreground">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 rounded border-border"
            checked={goodFaith}
            onChange={(e) => setGoodFaith(e.target.checked)}
          />
          <span>
            I have a good-faith belief that use of the material is not
            authorised by the copyright owner, its agent, or the law.
          </span>
        </label>

        <label className="flex items-start gap-2.5 text-sm text-muted-foreground">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 rounded border-border"
            checked={authority}
            onChange={(e) => setAuthority(e.target.checked)}
          />
          <span>
            The information in this notice is accurate, and I am the copyright
            owner or authorised to act on the owner&apos;s behalf.
          </span>
        </label>

        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        <TurnstileWidget
          siteKey={turnstileSiteKey}
          action="copyright_complaint"
          onToken={setTurnstileToken}
          resetSignal={turnstileReset}
        />

        <button
          type="submit"
          disabled={pending || !turnstileToken || !goodFaith || !authority}
          className="inline-flex h-11 items-center justify-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
        >
          {pending ? "Submitting…" : "Submit report"}
        </button>
      </form>
    </LegalPageShell>
  );
}

function Field({
  label,
  name,
  type = "text",
  required,
  maxLength,
  hint,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  maxLength?: number;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={name}
        className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
      >
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        required={required}
        maxLength={maxLength}
        className="h-11 w-full rounded-md border border-border bg-surface px-3 text-sm text-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
      />
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function TextArea({
  label,
  name,
  required,
  maxLength,
  hint,
}: {
  label: string;
  name: string;
  required?: boolean;
  maxLength?: number;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={name}
        className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
      >
        {label}
      </label>
      <textarea
        id={name}
        name={name}
        required={required}
        maxLength={maxLength}
        rows={4}
        className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
      />
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
