import { createFileRoute } from "@tanstack/react-router";

import {
  ContactMailto,
  LegalPageShell,
  LegalSection,
  OwnerReviewNotice,
} from "@/components/legal/LegalPageShell";
import { PRIVACY_VERSION } from "@/features/privacy/legal-versions";

export const Route = createFileRoute("/privacy")({
  component: PrivacyPage,
  head: () => ({
    meta: [
      { title: "Privacy Policy — NotYourManga" },
      {
        name: "description",
        content:
          "How NotYourManga collects, uses, and retains account and reading data.",
      },
    ],
  }),
});

function PrivacyPage() {
  return (
    <LegalPageShell
      title="Privacy Policy"
      description={`Document version ${PRIVACY_VERSION}. This page is a technical draft for operator review — not legal advice or a compliance certification.`}
    >
      <OwnerReviewNotice>
        <p>Legal entity / operator name: [OWNER REVIEW]</p>
        <p>Business address (if required): [OWNER REVIEW]</p>
        <p>
          Effective date: [OWNER REVIEW — currently version {PRIVACY_VERSION}]
        </p>
        <p>Governing jurisdiction: [OWNER REVIEW]</p>
        <p>
          Privacy contact: <ContactMailto kind="privacy" />
        </p>
      </OwnerReviewNotice>

      <LegalSection title="Information we collect">
        <p>
          We collect account identity from Supabase Auth (such as email address
          and authentication provider metadata), profile fields you choose
          (username and display name), and optional reading activity you create
          on the service (ratings, bookmarks, reading progress, and comments).
        </p>
        <p>
          We do not currently use Gravatar or store user avatar image files.
          Google OAuth may supply a display-name suggestion; we do not treat
          provider avatar URLs as a stored profile picture.
        </p>
      </LegalSection>

      <LegalSection title="Authentication and security providers">
        <p>
          <strong>Supabase Auth</strong> stores identity, sessions, and
          password/OAuth credentials under Supabase&apos;s controls.{" "}
          <strong>Google OAuth</strong> may be used for sign-in.{" "}
          <strong>Cloudflare Workers</strong> host the application.{" "}
          <strong>Cloudflare R2</strong> stores private manga media objects for
          the catalogue (administrator uploads), not personal avatar libraries.{" "}
          <strong>Cloudflare Turnstile</strong> helps reduce automated abuse on
          public forms.
        </p>
      </LegalSection>

      <LegalSection title="Purpose of collection">
        <p>
          We use this information to operate accounts, protect the service,
          remember reading preferences you save, respond to support or copyright
          contacts, and meet operational security needs such as rate limiting
          and abuse prevention.
        </p>
      </LegalSection>

      <LegalSection title="Security practices">
        <p>
          We use authenticated sessions, CSRF protections on server actions,
          content-security policy headers, private cache controls for account
          pages, and administrator multi-factor requirements for privileged
          catalogue operations. We do not publish low-level security
          configurations that would help attackers.
        </p>
      </LegalSection>

      <LegalSection title="International / cloud processing">
        <p>
          Processing occurs on cloud infrastructure operated by Supabase and
          Cloudflare. Data may be processed outside Australia depending on those
          providers&apos; regions. This policy does not claim that data is
          stored only in Australia.
        </p>
      </LegalSection>

      <LegalSection title="Retention">
        <p>
          Retention depends on whether an account is active, deleted, or subject
          to an operational hold. See the operator retention schedule in{" "}
          <code>docs/data-retention.md</code> for the current technical intent.
          Provider backups may persist copies after application deletion for a
          limited time under provider policy.
        </p>
      </LegalSection>

      <LegalSection title="Access, correction, and deletion">
        <p>
          Signed-in users can update username and display name from their
          library profile editor, download a personal-data export, and request
          account deletion from Security settings (non-administrators).
          Information that cannot be corrected in-product can be requested via{" "}
          <ContactMailto kind="privacy" />.
        </p>
        <p>
          Email address changing is not available in this product version.
          Administrator accounts cannot self-delete through the ordinary user
          workflow.
        </p>
      </LegalSection>

      <LegalSection title="Children / age">
        <p>
          [OWNER REVIEW: state the minimum age and whether the service is
          directed to children.] Until reviewed, do not use the service if you
          are below the age required in your region to consent to online
          services.
        </p>
      </LegalSection>

      <LegalSection title="Complaints and breach contact">
        <p>
          Privacy questions or complaints: <ContactMailto kind="privacy" />.
          Suspected security incidents can also be reported to{" "}
          <ContactMailto kind="support" />. Operator incident steps are
          documented internally in <code>docs/data-breach-response.md</code>.
          This service does not claim automated breach notification to
          regulators.
        </p>
      </LegalSection>

      <LegalSection title="Policy changes">
        <p>
          When this policy changes, we publish a new document version. Ordinary
          browsing does not silently accept future versions. Future re-consent,
          if required, will be requested explicitly (for example at sign-in or
          onboarding) and recorded with the new version identifier.
        </p>
      </LegalSection>
    </LegalPageShell>
  );
}
