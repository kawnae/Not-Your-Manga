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
import { useEffect, useRef, useState, type ReactNode } from "react";

import {
  FAQ_ITEMS,
  INFORMATION_SECTIONS,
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
          const isActive = section.id === activeSection;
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
                data-active={isActive ? "true" : undefined}
                className={cn(
                  "nym-info-nav-link group relative flex min-h-11 items-center overflow-hidden px-3 py-2.5 text-sm font-medium",
                  isActive
                    ? "font-bold text-foreground dark:text-white"
                    : "text-neutral-500 hover:font-bold hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100",
                )}
                aria-current={isActive ? "page" : undefined}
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
      <p className="text-base leading-relaxed text-neutral-500 dark:text-neutral-400">
        NotYourManga is a personal manga reading project built around a
        deliberately small, curated catalogue. Every title on the site is
        something I have read, so the library reflects personal reading rather
        than trying to catalogue everything.
      </p>
      <p className="text-base leading-relaxed text-neutral-500 dark:text-neutral-400">
        The aim is to provide a calm and straightforward place to discover a
        title, view its details, and read without unnecessary clutter. New manga
        and chapters are added as the collection grows, with weekly updates when
        possible.
      </p>
      <section className="space-y-3">
        <h2 className="text-2xl font-semibold text-foreground">
          Why it exists
        </h2>
        <p className="text-base leading-relaxed text-neutral-500 dark:text-neutral-400">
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
      body: "Explore the homepage, click Advanced on the search bar to find any manga that I read, jump to the latest one I read, or try a random one I read.",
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
          <h2 className="text-xl font-semibold text-foreground">
            {index + 1}. {step.title}
          </h2>
          <p className="text-base leading-relaxed text-neutral-500 dark:text-neutral-400">
            {step.body}
          </p>
        </li>
      ))}
    </ol>
  );
}

function FaqContent() {
  const [openValue, setOpenValue] = useState("");
  const [exitingValue, setExitingValue] = useState<string | null>(null);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    };
  }, []);

  function handleValueChange(next: string) {
    if (exitTimerRef.current) clearTimeout(exitTimerRef.current);

    if (openValue && openValue !== next) {
      const leaving = openValue;
      setExitingValue(leaving);
      exitTimerRef.current = setTimeout(() => {
        setExitingValue((current) => (current === leaving ? null : current));
      }, 160);
    } else {
      setExitingValue(null);
    }

    setOpenValue(next);
  }

  return (
    <AccordionPrimitive.Root
      type="single"
      collapsible
      value={openValue}
      onValueChange={handleValueChange}
      className="w-full border-t border-black/10 dark:border-white/10"
    >
      {FAQ_ITEMS.map((item, index) => {
        const itemValue = `faq-${index}`;
        const isOpen = openValue === itemValue;
        const isExiting = exitingValue === itemValue;

        return (
          <AccordionPrimitive.Item
            key={item.question}
            value={itemValue}
            className="border-b border-black/10 dark:border-white/10"
          >
            <AccordionPrimitive.Header className="flex">
              <AccordionPrimitive.Trigger
                className={cn(
                  "group flex w-full cursor-pointer items-start gap-3 py-5 text-left outline-none transition-colors",
                  "focus-visible:ring-2 focus-visible:ring-neutral-400 focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:focus-visible:ring-neutral-500",
                )}
              >
                <span
                  aria-hidden
                  className="relative mt-0.5 grid size-5 shrink-0 place-items-center text-foreground"
                >
                  <Plus
                    className="absolute size-4 transition-opacity duration-200 group-data-[state=open]:opacity-0"
                    strokeWidth={1.75}
                  />
                  <Minus
                    className="absolute size-4 opacity-0 transition-opacity duration-200 group-data-[state=open]:opacity-100"
                    strokeWidth={1.75}
                  />
                </span>
                <span className="min-w-0 flex-1 text-lg font-bold leading-snug text-foreground">
                  {item.question}
                </span>
              </AccordionPrimitive.Trigger>
            </AccordionPrimitive.Header>
            <AccordionPrimitive.Content className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
              <p
                className={cn(
                  "faq-answer pb-5 pl-8 text-base font-normal leading-relaxed text-neutral-500 dark:text-neutral-400",
                  isOpen && "faq-answer--enter",
                  isExiting && "faq-answer--exit",
                )}
              >
                {item.answer}
              </p>
            </AccordionPrimitive.Content>
          </AccordionPrimitive.Item>
        );
      })}
    </AccordionPrimitive.Root>
  );
}

function TermsContent() {
  return (
    <article className="space-y-8 text-pretty">
      <LegalSection title="1. Ability to Accept Terms of Service">
        <p>You must be at least 13 years old to use NotYourManga.</p>
        <p>
          By accessing the website, creating an account, or using any of its
          features, you confirm that you are at least 13 years old and are able
          to understand and accept these Terms of Service.
        </p>
        <p>
          If you are under 13 years old, you must not create an account or use
          the Service.
        </p>
      </LegalSection>

      <LegalSection title="2. General Use of the Service">
        <p>
          NotYourManga allows users to read available manga, manage their
          reading progress, create bookmarks, submit ratings, and participate in
          community features such as comments or reviews where available.
        </p>
        <p>You must not:</p>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>Attempt to access another user&apos;s account.</li>
          <li>
            Share, sell, transfer, or misuse another person&apos;s account.
          </li>
          <li>
            Attempt to bypass authentication, security measures, access
            restrictions, or rate limits.
          </li>
          <li>
            Use bots, scripts, scrapers, automated downloaders, or similar tools
            without my permission.
          </li>
          <li>
            Interfere with the website, its servers, database, storage, or
            normal operation.
          </li>
          <li>
            Upload or submit malicious code, harmful links, or content intended
            to damage the Service or another user.
          </li>
          <li>
            Impersonate another person or falsely represent your identity.
          </li>
          <li>
            Use the Service for illegal, abusive, fraudulent, or harmful
            activities.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="3. Spam & deceptive practices">
        <p>
          Spam, scams, fraud, deceptive links, fake promotions, repeated
          unwanted messages, and misleading content are not allowed on
          NotYourManga.
        </p>
        <p>
          You must not use comments, reviews, usernames, profile information, or
          other website features to advertise unrelated products or services,
          manipulate other users, collect personal information, or direct users
          towards unsafe websites.
        </p>
      </LegalSection>

      <LegalSection title="4. Sensitive or violent content">
        <p>
          Usernames, avatars, comments, reviews, profile information, and other
          submissions must not contain explicit sexual material or content
          intended to shock, exploit, threaten, or harass other users.
        </p>
        <p>
          Hate speech, threats, harassment, predatory behaviour, graphic
          violence, malicious attacks, doxxing, and content that encourages
          self-harm, abuse, illegal activity, or dangerous behaviour are not
          allowed on NotYourManga.
        </p>
        <p>
          You must not target another person based on characteristics such as
          race, nationality, ethnicity, religion, disability, sex, gender, or
          sexual orientation.
        </p>
        <p>Accounts involved may be suspended or permanently banned.</p>
      </LegalSection>

      <LegalSection title="5. Misinformation">
        <p>
          Content that intentionally deceives, impersonates, defrauds, or
          creates a serious risk of harm to other users is not allowed on
          NotYourManga.
        </p>
        <p>
          This includes false claims intended to scam users, manipulated content
          presented as genuine, harmful instructions, fraudulent links, fake
          account information, and misleading statements designed to damage
          another person.
        </p>
        <p>
          Opinions, interpretations, predictions, and discussions about manga
          are allowed, provided they are not used to harass, impersonate,
          defraud, or deliberately harm others.
        </p>
      </LegalSection>
    </article>
  );
}

function PrivacyContent() {
  return (
    <article className="space-y-8 text-pretty">
      <LegalSection title="1. What information NotYourManga collects">
        <p>
          When you create an account using Google or Apple, I may receive the
          following information from your chosen sign-in provider:
        </p>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>Your username and display name</li>
          <li>Your email address</li>
          <li>Your profile picture</li>
          <li>
            An account identifier used to connect your Google account to
            NotYourManga
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="2. What information NotYourManga does not collect">
        <p>
          I do not collect or store your Google or Apple password. Your sign-in
          provider — Google OAuth — handles your login credentials.
        </p>
      </LegalSection>

      <LegalSection title="3. How NotYourManga uses your information">
        <p>I use your information to:</p>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>
            Create and manage your account and allow you to sign in using Google
          </li>
          <li>
            Save your profile, bookmarks, ratings, comments, and reading
            progress
          </li>
          <li>
            Protect accounts and prevent fraud, spam, abuse, and security
            threats
          </li>
          <li>Troubleshoot technical problems</li>
          <li>
            Communicate with you about your account or the Service when
            necessary
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="4. How I share the information I collect">
        <p>
          I do not, and never, sell, rent, or trade your personal information.
        </p>
        <p>
          I may disclose information when reasonably necessary to comply with
          the law, respond to a valid legal request, or protect the rights and
          safety of users.
        </p>
      </LegalSection>

      <LegalSection title="5. Our use of cookies and tracking">
        <p>I use strictly necessary cookies and similar browser storage to:</p>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>Keep you signed in</li>
          <li>Maintain your authenticated session</li>
          <li>Remember essential preferences</li>
          <li>Protect your account</li>
          <li>Secure and operate the website</li>
        </ul>
        <p>
          These cookies are necessary for account authentication and website
          security. They are not used for advertising, selling, or cross-site
          tracking.
        </p>
      </LegalSection>

      <LegalSection title="6. The Service is not directed to children under the age of 13">
        <p>
          I do not knowingly collect personal information from people under 13.
          If I become aware that people under 13 created an account or provided
          personal information, I will delete that information.
        </p>
      </LegalSection>

      <LegalSection title="7. About deletion of your personal account">
        <p>You can delete your account by going to:</p>
        <p>Security Settings → Delete account</p>
        <p>
          Deleting your account removes the personal information associated,
          including your profile, authentication information, bookmarks,
          ratings, reading progress, and other private account data.
        </p>
        <p>
          Comments or other public contributions you previously submitted may
          remain visible. However, they will not be connected to your deleted
          account and will instead be associated with a generic deleted or ghost
          user.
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
      <h2 className="text-xl font-semibold text-foreground">{title}</h2>
      <div className="space-y-3 text-base leading-relaxed text-neutral-500 dark:text-neutral-400">
        {children}
      </div>
    </section>
  );
}
