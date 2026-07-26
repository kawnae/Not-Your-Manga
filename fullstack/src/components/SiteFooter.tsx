import { LegalNavLinks } from "@/components/legal/LegalNavLinks";

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <p className="font-meta">
          © 2026 NotYourManga · A minimalist manga reader
        </p>
        <LegalNavLinks className="flex flex-wrap gap-6 font-meta" />
      </div>
    </footer>
  );
}
