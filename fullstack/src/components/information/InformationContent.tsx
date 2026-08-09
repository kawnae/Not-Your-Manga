import { Link } from "@tanstack/react-router";
import * as AccordionPrimitive from "@radix-ui/react-accordion";
import {
  BadgeInfo,
  MessageCircleQuestion,
  Minus,
  Plus,
  ScrollText,
  ShieldCheck,
  Waypoints,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import {
  FAQ_ITEMS,
  INFORMATION_SECTIONS,
  LEGAL_LAST_UPDATED,
  type InformationSection,
} from "@/lib/information/sections";
import { cn } from "@/lib/utils";

const SECTION_ICONS: Record<InformationSection, LucideIcon> = {
  about: BadgeInfo,
  "how-it-works": Waypoints,
  faq: MessageCircleQuestion,
  terms: ScrollText,
  privacy: ShieldCheck,
};

export function InformationSidebar({
  activeSection,
  onSelect,
}: {
  activeSection: InformationSection;
  onSelect: (section: InformationSection) => void;
}) {
  return (
    <nav
      aria-label="Information sections"
      className="lg:sticky lg:top-[calc(var(--site-header-height)+2.5rem)] lg:self-start"
    >
      <ul className="flex flex-col gap-0.5 sm:max-lg:grid sm:max-lg:grid-cols-2 sm:max-lg:gap-2">
        {INFORMATION_SECTIONS.map((section) => {
          const active = section.id === activeSection;
          const Icon = SECTION_ICONS[section.id];
          return (
            <li key={section.id}>
              <Link
                to="/information"
                search={{ section: section.id }}
                replace
                onClick={(event) => {
                  event.preventDefault();
                  onSelect(section.id);
                }}
                aria-current={active ? "page" : undefined}
                data-active={active ? "true" : undefined}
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
                <span className="relative z-10">{section.label}</span>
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
  if (section === "about") return <AboutContent />;
  if (section === "how-it-works") return <HowItWorksContent />;
  if (section === "faq") return <FaqContent />;
  if (section === "terms") return <TermsContent />;
  return <PrivacyContent />;
}

function AboutContent() {
  return (
    <article className="space-y-7 text-pretty">
      <p className="text-base leading-relaxed text-muted-foreground">
        NotYourManga is a discovery and tracking platform for manga, manhwa and
        manhua. It helps you find titles, organise a personal list, record
        chapter and volume progress, rate titles on a local 1–5 scale and
        discuss them with the community.
      </p>
      <LegalSection title="A tracker, not a reader">
        <p>
          NotYourManga does not host manga chapters, page images or a built-in
          reader. Catalogue descriptions and cover references come from an
          MyAnimeList through a server-side catalogue adapter; the original
          works remain with their respective rights holders and reading
          services.
        </p>
      </LegalSection>
      <LegalSection title="What belongs to NotYourManga">
        <p>
          Your list state, manual progress, NotYourManga ratings, comments,
          reports and moderation records are local product data. External
          provider scores are never mixed into the NotYourManga rating average.
        </p>
      </LegalSection>
    </article>
  );
}

function HowItWorksContent() {
  const steps = [
    [
      "Discover",
      "Browse, search or use discovery routes to find provider-backed manga metadata.",
    ],
    [
      "Open a title",
      "Review its synopsis, format, status, creators, genres and known chapter or volume totals.",
    ],
    [
      "Add it to your list",
      "Choose Reading, Completed, On-Hold, Plan to Read or Dropped.",
    ],
    [
      "Track manually",
      "Update chapter and volume progress at any time. Unknown totals and ongoing series are supported.",
    ],
    [
      "Rate and discuss",
      "Signed-in community members can leave a separate NotYourManga 1–5 rating and manga-level comments.",
    ],
  ] as const;
  return (
    <ol className="space-y-6">
      {steps.map(([title, body], index) => (
        <li key={title}>
          <h2 className="text-xl font-semibold">
            {index + 1}. {title}
          </h2>
          <p className="mt-2 leading-relaxed text-muted-foreground">{body}</p>
        </li>
      ))}
    </ol>
  );
}

function FaqContent() {
  const [open, setOpen] = useState("");
  return (
    <AccordionPrimitive.Root
      type="single"
      collapsible
      value={open}
      onValueChange={setOpen}
      className="w-full border-t border-panel-border"
    >
      {FAQ_ITEMS.map((item, index) => (
        <AccordionPrimitive.Item
          key={item.question}
          value={`faq-${index}`}
          className="border-b border-panel-border"
        >
          <AccordionPrimitive.Header className="flex">
            <AccordionPrimitive.Trigger className="group flex w-full cursor-pointer items-start gap-3 py-5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-neutral-400">
              <span
                aria-hidden
                className="relative mt-0.5 grid size-5 shrink-0 place-items-center"
              >
                <Plus className="absolute size-4 transition-opacity group-data-[state=open]:opacity-0" />
                <Minus className="absolute size-4 opacity-0 transition-opacity group-data-[state=open]:opacity-100" />
              </span>
              <span className="min-w-0 flex-1 text-lg font-bold leading-snug">
                {item.question}
              </span>
            </AccordionPrimitive.Trigger>
          </AccordionPrimitive.Header>
          <AccordionPrimitive.Content className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
            <p className="pb-5 pl-8 text-base leading-relaxed text-muted-foreground">
              {item.answer}
            </p>
          </AccordionPrimitive.Content>
        </AccordionPrimitive.Item>
      ))}
    </AccordionPrimitive.Root>
  );
}

function TermsContent() {
  return (
    <LegalDocument
      intro={`Last updated ${LEGAL_LAST_UPDATED}. By using NotYourManga, you agree to these terms.`}
    >
      <LegalSection title="1. Eligibility and accounts">
        <p>
          You must be at least 13 and provide accurate account information. Keep
          credentials secure and do not access, transfer or impersonate another
          person&apos;s account.
        </p>
      </LegalSection>
      <LegalSection title="2. Service scope">
        <p>
          NotYourManga provides catalogue discovery, personal tracking, local
          ratings and community discussion. It does not provide or license
          readable manga chapters. Metadata and cover artwork may be supplied by
          third parties and remain subject to their terms and rights.
        </p>
      </LegalSection>
      <LegalSection title="3. Acceptable use">
        <p>
          Do not bypass security or rate limits; scrape or automate the service
          without permission; submit malware, spam, scams or unsafe links;
          harass, threaten, exploit or doxx others; post illegal or
          rights-infringing material; or interfere with availability.
        </p>
      </LegalSection>
      <LegalSection title="4. Community content">
        <p>
          You retain responsibility for comments and reports you submit. You
          grant NotYourManga the limited permission needed to store, display and
          moderate that content. Spoilers should be marked. Content may be
          hidden or removed when it breaches these terms.
        </p>
      </LegalSection>
      <LegalSection title="5. Moderation">
        <p>
          Accounts may be warned, suspended or banned, and comments may be
          hidden or removed. Administrative actions are audited. Attempts to
          evade enforcement may lead to further restrictions.
        </p>
      </LegalSection>
      <LegalSection title="6. Availability and accuracy">
        <p>
          The service and external metadata are provided as available. Titles,
          totals, descriptions and artwork can be incomplete, delayed or
          incorrect. You remain responsible for your manual tracking choices.
        </p>
      </LegalSection>
      <LegalSection title="7. Changes and termination">
        <p>
          Features or these terms may change as the platform evolves. Material
          changes will update the date above. You may stop using the service or
          delete your account through Security Settings.
        </p>
      </LegalSection>
    </LegalDocument>
  );
}

function PrivacyContent() {
  return (
    <LegalDocument
      intro={`Last updated ${LEGAL_LAST_UPDATED}. This policy describes data used by the current tracker product.`}
    >
      <LegalSection title="1. Data we process">
        <p>
          Account data includes your email address, username, authentication
          identifiers and security state. Product data includes library
          statuses, chapter and volume progress, ratings, comments, reports and
          related timestamps. Security logs may contain request identifiers,
          coarse technical details and moderation audit records.
        </p>
      </LegalSection>
      <LegalSection title="2. Sign-in">
        <p>
          Email/password and Google OAuth are supported. NotYourManga does not
          receive your Google password. Supabase provides authentication and
          database services.
        </p>
      </LegalSection>
      <LegalSection title="3. Catalogue providers and covers">
        <p>
          Search and discovery requests are sent server-side to the MyAnimeList
          catalogue API. Cover artwork loads from MyAnimeList&apos;s approved
          image host, which may receive ordinary request data such as your IP
          address and browser headers. Provider credentials never ship to your
          browser.
        </p>
      </LegalSection>
      <LegalSection title="4. Cookies and local storage">
        <p>
          Essential cookies maintain authenticated sessions and security.
          Browser storage remembers interface preferences, consent state and
          recent manga searches. It is not used for cross-site behavioural
          advertising.
        </p>
      </LegalSection>
      <LegalSection title="5. Service providers">
        <p>
          Cloudflare operates application delivery and bot protection, including
          Turnstile. Supabase operates authentication and PostgreSQL storage.
          Google handles Google OAuth when you choose it. These providers
          process data under their own applicable terms.
        </p>
      </LegalSection>
      <LegalSection title="6. Sharing and safety">
        <p>
          Personal data is not sold. It may be disclosed when required by law or
          reasonably necessary to protect users, investigate abuse, enforce
          these terms or secure the service. Public comments and usernames are
          visible to other visitors.
        </p>
      </LegalSection>
      <LegalSection title="7. Retention and deletion">
        <p>
          Tracker state is kept while your account exists. Lifetime chapter
          totals deliberately do not decrease when you lower progress or remove
          a title. Deleting your account through Security Settings removes the
          profile and user-owned tracker entries, ratings, comments and reports
          under the current database cascade rules; shared manga metadata
          remains.
        </p>
      </LegalSection>
      <LegalSection title="8. Children and contact">
        <p>
          The service is not directed to children under 13. Privacy or account
          questions may be raised through the project&apos;s published support
          or repository channels.
        </p>
      </LegalSection>
    </LegalDocument>
  );
}

function LegalDocument({
  intro,
  children,
}: {
  intro: string;
  children: ReactNode;
}) {
  return (
    <article className="space-y-8 text-pretty">
      <p className="leading-relaxed text-muted-foreground">{intro}</p>
      {children}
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
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="space-y-3 text-base leading-relaxed text-muted-foreground">
        {children}
      </div>
    </section>
  );
}
