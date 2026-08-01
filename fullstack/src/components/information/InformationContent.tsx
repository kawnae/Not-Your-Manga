import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import {
  FAQ_ITEMS,
  INFORMATION_SECTIONS,
  LEGAL_LAST_UPDATED,
  type InformationSection,
} from "@/lib/information/sections";
import { FOOTER_GITHUB_URL } from "@/lib/site-footer";
import { cn } from "@/lib/utils";

export function InformationSidebar({
  activeSection,
}: {
  activeSection: InformationSection;
}) {
  return (
    <nav aria-label="Information sections" className="lg:sticky lg:top-20">
      <ul className="flex flex-col gap-1 sm:max-lg:grid sm:max-lg:grid-cols-2 sm:max-lg:gap-2">
        {INFORMATION_SECTIONS.map((section) => {
          const isActive = section.id === activeSection;
          return (
            <li key={section.id}>
              <Link
                to="/information"
                search={{ section: section.id }}
                className={cn(
                  "flex min-h-10 items-center rounded-md border-l-2 px-3 py-2 text-sm transition-colors",
                  isActive
                    ? "border-accent bg-accent/10 font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:bg-surface hover:text-foreground",
                )}
                aria-current={isActive ? "page" : undefined}
              >
                {section.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function InformationSectionContent({
  section,
}: {
  section: InformationSection;
}) {
  switch (section) {
    case "about":
      return <AboutContent />;
    case "how-it-works":
      return <HowItWorksContent />;
    case "faq":
      return <FaqContent />;
    case "terms":
      return <TermsContent />;
    case "privacy":
      return <PrivacyContent />;
    default:
      return <AboutContent />;
  }
}

function AboutContent() {
  return (
    <article className="space-y-6 text-pretty">
      <p className="text-base leading-relaxed text-muted-foreground">
        NotYourManga is a personal manga reading project built around a
        deliberately small, curated catalogue. Every title on the site is
        something I have read, so the library reflects personal reading rather
        than trying to catalogue everything.
      </p>
      <p className="text-base leading-relaxed text-muted-foreground">
        The aim is to provide a calm and straightforward place to discover a
        title, view its details, and read without unnecessary clutter. New manga
        and chapters are added as the collection grows, with weekly updates when
        possible.
      </p>
      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-foreground">
          Why it exists
        </h2>
        <p className="text-base leading-relaxed text-muted-foreground">
          NotYourManga combines a personal manga collection with a full-stack
          software project focused on responsive reading, secure accounts,
          reliable progress tracking, and a clean experience across mobile and
          desktop.
        </p>
      </section>
    </article>
  );
}

function HowItWorksContent() {
  const steps = [
    {
      title: "Browse the catalogue",
      body: "Explore the homepage, open Browse all to see every published title, jump to the latest addition with This week, or try Random when you want a surprise pick.",
    },
    {
      title: "View manga details",
      body: "Each manga page shows its synopsis, genres, rating, and the chapters currently available to read.",
    },
    {
      title: "Read a chapter",
      body: "Open a published chapter in the responsive reader, which is designed for comfortable reading on mobile phones, tablets, laptops, and desktop screens.",
    },
    {
      title: "Save personal activity",
      body: "Signed-in readers can bookmark titles, save reading progress, leave ratings, and post comments where those features are available for the title.",
    },
    {
      title: "Return where you stopped",
      body: "When you are signed in, saved reading progress lets you continue from your previous chapter and reading position.",
    },
  ];

  return (
    <ol className="space-y-6">
      {steps.map((step, index) => (
        <li key={step.title} className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-foreground">
            {index + 1}. {step.title}
          </h2>
          <p className="text-base leading-relaxed text-muted-foreground">
            {step.body}
          </p>
        </li>
      ))}
    </ol>
  );
}

function FaqContent() {
  return (
    <div className="space-y-3">
      {FAQ_ITEMS.map((item) => (
        <details
          key={item.question}
          className="group rounded-md border border-border bg-card px-4 py-3"
        >
          <summary className="cursor-pointer list-none font-medium text-foreground marker:hidden [&::-webkit-details-marker]:hidden">
            <span className="flex items-center justify-between gap-4">
              {item.question}
              <span
                aria-hidden
                className="text-muted-foreground transition group-open:rotate-45"
              >
                +
              </span>
            </span>
          </summary>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {item.answer}
          </p>
        </details>
      ))}
    </div>
  );
}

function TermsContent() {
  return (
    <article className="space-y-8 text-pretty">
      <p className="font-meta text-sm text-muted-foreground">
        Last updated: {LEGAL_LAST_UPDATED}
      </p>

      <LegalSection title="1. Acceptance of these terms">
        <p>
          By using NotYourManga, you agree to these Terms of Service. If you do
          not agree, please do not use the website or related services.
        </p>
      </LegalSection>

      <LegalSection title="2. Purpose of the service">
        <p>
          NotYourManga provides a curated manga browsing and reading experience.
          Where available, signed-in users may also access account-based
          community and reading features such as bookmarks, progress tracking,
          ratings, and comments.
        </p>
      </LegalSection>

      <LegalSection title="3. Eligibility">
        <p>
          You must be at least 16 years old to create an account or use
          account-based features on NotYourManga. If you are under the age of
          majority where you live, you must have permission from a parent or
          legal guardian.
        </p>
      </LegalSection>

      <LegalSection title="4. Accounts">
        <p>You are responsible for:</p>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>Providing accurate account information</li>
          <li>Protecting access to your account</li>
          <li>Activity performed through your account</li>
          <li>
            Informing the service when you believe your account has been
            compromised
          </li>
        </ul>
        <p className="mt-3">
          Authentication is handled through the project&apos;s identity
          provider; NotYourManga does not store your password directly.
        </p>
      </LegalSection>

      <LegalSection title="5. Acceptable use">
        <p>You must not:</p>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>Attempt to bypass authentication or authorization</li>
          <li>Disrupt the website or its infrastructure</li>
          <li>Submit malicious code</li>
          <li>Abuse comments, ratings, or community features</li>
          <li>Impersonate another person</li>
          <li>
            Perform automated access that damages or unreasonably burdens the
            service
          </li>
          <li>Use the service for unlawful activity</li>
        </ul>
      </LegalSection>

      <LegalSection title="6. User-submitted content">
        <p>
          You remain responsible for comments, ratings, and other content you
          submit. NotYourManga may display, moderate, or remove submitted
          content when necessary to operate the service or enforce these terms.
          This does not claim ownership of your original content.
        </p>
      </LegalSection>

      <LegalSection title="7. Content and availability">
        <p>
          Catalogue information and chapter availability may change. Features
          may be modified, suspended, or removed. Continuous or error-free
          access is not guaranteed, and titles may be corrected, reorganised, or
          removed.
        </p>
      </LegalSection>

      <LegalSection title="8. Intellectual property">
        <p>
          The NotYourManga name, interface, original software, and original
          design elements belong to the project. Third-party manga names,
          artwork, characters, and related materials remain the property of
          their respective owners. Nothing in these terms implies ownership of
          third-party manga content.
        </p>
      </LegalSection>

      <LegalSection title="9. Suspension and termination">
        <p>
          Access may be restricted or terminated when a user violates these
          terms, abuses the service, or creates security or legal risk.
        </p>
      </LegalSection>

      <LegalSection title="10. Disclaimer">
        <p>
          The service is provided on an &ldquo;as available&rdquo; basis.
          Information on the site may contain errors or become outdated.
        </p>
      </LegalSection>

      <LegalSection title="11. Changes to these terms">
        <p>
          These terms may be updated from time to time. The displayed
          last-updated date will change when revisions are made.
        </p>
      </LegalSection>

      <LegalSection title="12. Contact">
        <p>
          Questions about these terms may be raised through the public
          NotYourManga GitHub profile linked in the footer (
          <a
            href={FOOTER_GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-secondary underline-offset-4 hover:underline"
          >
            {FOOTER_GITHUB_URL}
          </a>
          ).
        </p>
      </LegalSection>
    </article>
  );
}

function PrivacyContent() {
  return (
    <article className="space-y-8 text-pretty">
      <p className="font-meta text-sm text-muted-foreground">
        Last updated: {LEGAL_LAST_UPDATED}
      </p>

      <LegalSection title="1. Information collected">
        <p>The service may process:</p>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>Account email and authentication identifiers</li>
          <li>Profile information you provide</li>
          <li>Bookmarks</li>
          <li>Ratings</li>
          <li>Comments</li>
          <li>Reading progress</li>
          <li>Account security and operational records</li>
          <li>
            Technical information needed to operate and protect the service
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="2. How information is used">
        <p>Information is used to:</p>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>Create and secure accounts</li>
          <li>Provide bookmarks and saved reading progress</li>
          <li>Display ratings and comments</li>
          <li>Maintain and improve the website</li>
          <li>Prevent abuse</li>
          <li>Diagnose operational problems</li>
          <li>Meet legal obligations where applicable</li>
        </ul>
      </LegalSection>

      <LegalSection title="3. Authentication and local browser storage">
        <p>
          The website may use authentication session cookies or equivalent
          secure session storage. Local browser storage may also be used for
          preferences such as the light or dark theme. A separate Cookies page
          is not provided; this notice covers those uses.
        </p>
      </LegalSection>

      <LegalSection title="4. Service providers">
        <p>
          Trusted service providers may process information for authentication,
          database hosting, website hosting, media storage and delivery, and
          security or infrastructure operations. Internal secret configuration
          is not exposed publicly.
        </p>
      </LegalSection>

      <LegalSection title="5. Information sharing">
        <p>
          Personal information is not sold. Information may be shared only with
          service providers needed to operate the website, when required by law,
          to investigate fraud, abuse, or security incidents, or during a
          legitimate transfer of the project where applicable.
        </p>
      </LegalSection>

      <LegalSection title="6. Data retention">
        <p>
          Information is retained only while reasonably required to provide the
          service, maintain security, resolve disputes, or meet legal
          obligations.
        </p>
      </LegalSection>

      <LegalSection title="7. User choices">
        <p>You may:</p>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>Update available profile information</li>
          <li>
            Remove bookmarks or other personal activity where the interface
            supports it
          </li>
          <li>Control local browser storage through browser settings</li>
        </ul>
      </LegalSection>

      <LegalSection title="8. Security">
        <p>
          Reasonable technical and organisational safeguards are used, but no
          online system can guarantee absolute security.
        </p>
      </LegalSection>

      <LegalSection title="9. Children’s privacy">
        <p>
          The service is not intended for users who cannot legally consent to
          account and data processing in their location.
        </p>
      </LegalSection>

      <LegalSection title="10. Changes to this privacy notice">
        <p>
          This notice may be revised from time to time. The last-updated date
          will reflect material changes.
        </p>
      </LegalSection>

      <LegalSection title="11. Contact">
        <p>
          Privacy questions may be raised through the public NotYourManga GitHub
          profile linked in the footer (
          <a
            href={FOOTER_GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-secondary underline-offset-4 hover:underline"
          >
            {FOOTER_GITHUB_URL}
          </a>
          ).
        </p>
      </LegalSection>
    </article>
  );
}

function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-lg font-semibold text-foreground">
        {title}
      </h2>
      <div className="space-y-3 text-base leading-relaxed text-muted-foreground">
        {children}
      </div>
    </section>
  );
}
