import { createFileRoute } from "@tanstack/react-router";

import {
  LegalPageShell,
  LegalSection,
  OwnerReviewNotice,
} from "@/components/legal/LegalPageShell";

export const Route = createFileRoute("/cookies")({
  component: CookiesPage,
  head: () => ({
    meta: [
      { title: "Cookies and storage — NotYourManga" },
      {
        name: "description",
        content:
          "Cookies and browser storage used by NotYourManga for authentication and preferences.",
      },
    ],
  }),
});

function CookiesPage() {
  return (
    <LegalPageShell
      title="Cookies and local storage"
      description="This page describes technologies actually used by the current application. It is not a marketing cookie policy."
    >
      <OwnerReviewNotice>
        <p>
          No consent banner is shown because the audit found only necessary
          authentication/security storage and a local theme preference — no
          analytics or advertising cookies.
        </p>
        <p>
          If non-essential tracking is added later, implement consent before
          enabling it.
        </p>
      </OwnerReviewNotice>

      <LegalSection title="Authentication cookies">
        <p>
          Supabase Auth stores session cookies through the official SSR cookie
          adapter. Cookie names are project-specific (typically prefixed with{" "}
          <code>sb-</code> and may be chunked). These cookies are required to
          keep you signed in. Authentication state is not stored in{" "}
          <code>localStorage</code>.
        </p>
      </LegalSection>

      <LegalSection title="Security protections">
        <p>
          Server actions use CSRF protections based on Origin/Referer checks.
          The application does not set a separate named CSRF cookie today.
          Cloudflare Turnstile may set provider-controlled storage while
          verifying public forms.
        </p>
      </LegalSection>

      <LegalSection title="Theme preference">
        <p>
          The theme toggle stores <code>notyourmanga-theme</code> in{" "}
          <code>localStorage</code> with values <code>light</code> or{" "}
          <code>dark</code>. This is a functional preference, not advertising
          tracking.
        </p>
      </LegalSection>

      <LegalSection title="Unused UI cookie helper">
        <p>
          A shadcn sidebar helper can write a <code>sidebar_state</code> cookie,
          but the live application shell does not currently mount that sidebar
          provider. It is listed here for honesty if that component is reused.
        </p>
      </LegalSection>

      <LegalSection title="What we do not use today">
        <p>
          No analytics cookies, advertising pixels, marketing pixels, or
          sessionStorage-based auth mirrors were found in the application audit
          for this release.
        </p>
      </LegalSection>
    </LegalPageShell>
  );
}
