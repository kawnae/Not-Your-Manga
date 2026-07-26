import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { SiteHeader } from "@/components/SiteHeader";
import {
  displayContactEmail,
  getPublicContactConfig,
} from "@/features/privacy/contact-config";

export function LegalPageShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <p className="font-meta text-xs uppercase tracking-wider text-muted-foreground">
          Legal
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          {title}
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">{description}</p>
        <div className="prose-legal mt-10 space-y-8 text-sm leading-relaxed text-foreground">
          {children}
        </div>
        <nav
          aria-label="Other legal pages"
          className="mt-12 flex flex-wrap gap-4 border-t border-border pt-6 font-meta text-sm text-muted-foreground"
        >
          <Link to="/privacy" className="hover:text-foreground">
            Privacy
          </Link>
          <Link to="/terms" className="hover:text-foreground">
            Terms
          </Link>
          <Link to="/cookies" className="hover:text-foreground">
            Cookies
          </Link>
          <Link to="/copyright" className="hover:text-foreground">
            Copyright
          </Link>
        </nav>
      </main>
    </div>
  );
}

export function OwnerReviewNotice({ children }: { children: ReactNode }) {
  return (
    <aside
      className="rounded-md border border-dashed border-border bg-surface px-4 py-3 text-sm text-muted-foreground"
      role="note"
    >
      <p className="font-meta text-xs uppercase tracking-wider text-foreground">
        Owner / legal review required
      </p>
      <div className="mt-2 space-y-1">{children}</div>
    </aside>
  );
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h2 className="font-display text-xl font-semibold text-foreground">
        {title}
      </h2>
      <div className="mt-3 space-y-3 text-muted-foreground [&_strong]:text-foreground">
        {children}
      </div>
    </section>
  );
}

export function ContactMailto({
  kind,
}: {
  kind: "support" | "privacy" | "copyright";
}) {
  const config = getPublicContactConfig();
  const mapped = {
    support: displayContactEmail(
      config.supportEmail,
      config.placeholders.support,
    ),
    privacy: displayContactEmail(
      config.privacyEmail,
      config.placeholders.privacy,
    ),
    copyright: displayContactEmail(
      config.copyrightEmail,
      config.placeholders.copyright,
    ),
  }[kind];

  if (mapped.email) {
    return (
      <a
        href={`mailto:${mapped.email}`}
        className="text-foreground underline-offset-4 hover:underline"
      >
        {mapped.email}
      </a>
    );
  }

  return (
    <span className="font-mono text-xs text-muted-foreground">
      {mapped.display}
    </span>
  );
}
