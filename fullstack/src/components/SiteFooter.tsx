import { Link } from "@tanstack/react-router";
import { FaGithub, FaLinkedin } from "react-icons/fa";

import { BrandLogo } from "@/components/BrandLogo";
import { BrandWordmark } from "@/components/BrandWordmark";
import {
  FOOTER_BRAND_LINE_ONE,
  FOOTER_BRAND_LINE_TWO,
  FOOTER_GITHUB_URL,
  FOOTER_LINKEDIN_URL,
} from "@/lib/site-footer";
import { cn } from "@/lib/utils";

type FooterNavLink = {
  label: string;
  to: string;
  search?: Record<string, string>;
  preload?: false;
  external?: boolean;
  href?: string;
};

const discoverLinks: FooterNavLink[] = [
  { label: "This week", to: "/discover/this-week", preload: false },
  { label: "Random", to: "/discover/random", preload: false },
  { label: "Browse all", to: "/browse" },
];

const websiteLinks: FooterNavLink[] = [
  { label: "About", to: "/information", search: { section: "about" } },
  {
    label: "How it works",
    to: "/information",
    search: { section: "how-it-works" },
  },
  { label: "FAQ", to: "/information", search: { section: "faq" } },
];

const legalLinks: FooterNavLink[] = [
  {
    label: "Terms of Service",
    to: "/information",
    search: { section: "terms" },
  },
  {
    label: "Privacy Policy",
    to: "/information",
    search: { section: "privacy" },
  },
];

const socialLinks = [
  {
    label: "GitHub",
    href: FOOTER_GITHUB_URL,
    Icon: FaGithub,
  },
  {
    label: "LinkedIn",
    href: FOOTER_LINKEDIN_URL,
    Icon: FaLinkedin,
  },
] as const;

function FooterNavColumn({
  headingId,
  title,
  children,
}: {
  headingId: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h2
        id={headingId}
        className="font-meta text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-footer-heading"
      >
        {title}
      </h2>
      <nav aria-labelledby={headingId} className="mt-4">
        <ul className="flex flex-col gap-0.5">{children}</ul>
      </nav>
    </div>
  );
}

function FooterInternalLink({ link }: { link: FooterNavLink }) {
  return (
    <li>
      <Link
        to={link.to}
        search={link.search}
        preload={link.preload}
        className={cn(
          "inline-flex min-h-9 items-center text-sm text-footer-foreground transition-colors",
          "hover:text-footer-link-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-footer-ring focus-visible:ring-offset-2 focus-visible:ring-offset-footer-background",
        )}
      >
        {link.label}
      </Link>
    </li>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-footer-heading/20 bg-footer-background text-footer-foreground">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
        <div className="grid gap-10 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start lg:gap-8 xl:gap-10">
          <div className="flex max-w-xs flex-col gap-3">
            <Link
              to="/"
              aria-label="NotYourManga home"
              className="flex w-fit items-center gap-2.5"
            >
              <BrandLogo size={42} surface="dark-surface" />
              <BrandWordmark
                decorative
                lockup
                className="text-[1.65rem] text-footer-foreground"
              />
            </Link>
            <p className="max-w-[17rem] text-left text-sm leading-relaxed text-footer-muted">
              {FOOTER_BRAND_LINE_ONE}
            </p>
            <p className="max-w-[17rem] text-left text-sm leading-relaxed text-footer-muted">
              {FOOTER_BRAND_LINE_TWO}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:w-max lg:max-w-full lg:grid-cols-4 lg:justify-self-end lg:gap-8 xl:gap-10">
            <FooterNavColumn headingId="footer-discover" title="Discover">
              {discoverLinks.map((link) => (
                <FooterInternalLink key={link.label} link={link} />
              ))}
            </FooterNavColumn>

            <FooterNavColumn headingId="footer-website" title="Website">
              {websiteLinks.map((link) => (
                <FooterInternalLink key={link.label} link={link} />
              ))}
            </FooterNavColumn>

            <FooterNavColumn headingId="footer-legal" title="Legal">
              {legalLinks.map((link) => (
                <FooterInternalLink key={link.label} link={link} />
              ))}
            </FooterNavColumn>

            <FooterNavColumn headingId="footer-socials" title="Socials">
              {socialLinks.map(({ label, href, Icon }) => (
                <li key={label}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      "inline-flex min-h-9 items-center gap-2 text-sm text-footer-foreground transition-colors",
                      "hover:text-footer-link-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-footer-ring focus-visible:ring-offset-2 focus-visible:ring-offset-footer-background",
                    )}
                  >
                    <Icon aria-hidden className="h-4 w-4 shrink-0" />
                    <span>{label}</span>
                  </a>
                </li>
              ))}
            </FooterNavColumn>
          </div>
        </div>
      </div>
    </footer>
  );
}
