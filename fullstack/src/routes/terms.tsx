import { createFileRoute } from "@tanstack/react-router";

import {
  ContactMailto,
  LegalPageShell,
  LegalSection,
  OwnerReviewNotice,
} from "@/components/legal/LegalPageShell";
import { TERMS_VERSION } from "@/features/privacy/legal-versions";

export const Route = createFileRoute("/terms")({
  component: TermsPage,
  head: () => ({
    meta: [
      { title: "Terms of Service — NotYourManga" },
      {
        name: "description",
        content: "Terms governing use of the NotYourManga reading service.",
      },
    ],
  }),
});

function TermsPage() {
  return (
    <LegalPageShell
      title="Terms of Service"
      description={`Document version ${TERMS_VERSION}. Technical draft for owner/legal review — not legal advice.`}
    >
      <OwnerReviewNotice>
        <p>Operator / legal entity: [OWNER REVIEW]</p>
        <p>Effective date: [OWNER REVIEW — version {TERMS_VERSION}]</p>
        <p>Governing law / jurisdiction: [OWNER REVIEW]</p>
        <p>
          Contact: <ContactMailto kind="support" />
        </p>
      </OwnerReviewNotice>

      <LegalSection title="Eligibility">
        <p>
          You must be able to form a binding agreement in your region and meet
          any minimum age stated in the Privacy Policy after owner review.
        </p>
      </LegalSection>

      <LegalSection title="Account responsibility">
        <p>
          You are responsible for activity under your account, for keeping
          credentials confidential, and for completing multi-factor steps when
          required for administrator access.
        </p>
      </LegalSection>

      <LegalSection title="Acceptable use">
        <p>
          Use the service to browse and read catalogue content and to manage
          your own library data. Do not attempt to bypass authentication, scrape
          aggressively, interfere with other users, upload malware, or probe the
          service for vulnerabilities except through coordinated disclosure to{" "}
          <ContactMailto kind="support" />.
        </p>
      </LegalSection>

      <LegalSection title="User-generated content">
        <p>
          Comments and similar contributions must not infringe others&apos;
          rights or include unlawful content. We may hide or remove content when
          reviewing reports. Account deletion currently removes your authored
          comments through database cascade rules.
        </p>
      </LegalSection>

      <LegalSection title="Intellectual property complaints">
        <p>
          Copyright concerns should follow the process on the{" "}
          <a
            href="/copyright"
            className="text-foreground underline-offset-4 hover:underline"
          >
            Copyright
          </a>{" "}
          page. Submitting a complaint does not automatically remove content.
        </p>
      </LegalSection>

      <LegalSection title="Service availability">
        <p>
          The service may change, break, or become unavailable. We do not
          guarantee uninterrupted access or permanent availability of any title.
        </p>
      </LegalSection>

      <LegalSection title="Account suspension or deletion">
        <p>
          We may suspend or delete accounts that abuse the service. You may
          delete a non-administrator account from Security settings after
          confirming the action. Administrator accounts require a separate
          controlled process.
        </p>
      </LegalSection>

      <LegalSection title="Warranty and liability">
        <p>
          [OWNER REVIEW: insert jurisdiction-appropriate warranty and liability
          wording. Do not rely on aggressive or misleading waiver language.]
          Until reviewed, the service is provided as available without
          additional warranties beyond those that cannot be excluded by law.
        </p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>
          We may update these terms and publish a new version identifier.
          Material changes that require re-acceptance will be requested
          explicitly rather than implied by continued browsing alone.
        </p>
      </LegalSection>
    </LegalPageShell>
  );
}
