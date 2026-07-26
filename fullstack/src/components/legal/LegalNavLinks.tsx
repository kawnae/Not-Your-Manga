import { Link } from "@tanstack/react-router";

import { useAuth } from "@/lib/auth";

const legalLinks = [
  { to: "/privacy" as const, label: "Privacy" },
  { to: "/terms" as const, label: "Terms" },
  { to: "/cookies" as const, label: "Cookies" },
  { to: "/copyright" as const, label: "Copyright" },
];

export function LegalNavLinks({
  className = "flex flex-wrap gap-4",
}: {
  className?: string;
}) {
  const { user } = useAuth();

  return (
    <nav aria-label="Legal" className={className}>
      {legalLinks.map((link) => (
        <Link
          key={link.to}
          to={link.to}
          className="transition hover:text-foreground"
        >
          {link.label}
        </Link>
      ))}
      {user ? (
        <Link
          to="/settings/security"
          search={{ enroll: undefined }}
          className="transition hover:text-foreground"
        >
          Account settings
        </Link>
      ) : null}
    </nav>
  );
}
