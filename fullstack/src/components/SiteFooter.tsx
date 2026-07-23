export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <p className="font-meta">
          © 2026 NotYourManga · A minimalist manga reader
        </p>
        <div className="flex gap-6 font-meta">
          <a href="#" className="transition hover:text-foreground">
            About
          </a>
          <a href="#" className="transition hover:text-foreground">
            Terms
          </a>
          <a href="#" className="transition hover:text-foreground">
            Privacy
          </a>
        </div>
      </div>
    </footer>
  );
}
