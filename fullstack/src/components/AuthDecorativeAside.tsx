type AuthDecorativeAsideProps = {
  headline: string;
  description: string;
};

export function AuthDecorativeAside({
  headline,
  description,
}: AuthDecorativeAsideProps) {
  return (
    <aside className="relative hidden overflow-hidden rounded-2xl border border-border bg-surface lg:block">
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,hsl(var(--accent)/0.35),transparent_42%),radial-gradient(circle_at_85%_10%,hsl(var(--accent)/0.2),transparent_38%),linear-gradient(165deg,hsl(var(--surface)),hsl(var(--background)))]"
      />
      <div
        aria-hidden
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(135deg, currentColor 0, currentColor 1px, transparent 1px, transparent 12px)",
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/35 to-transparent" />
      <div className="relative flex h-full min-h-[28rem] flex-col justify-between p-10">
        <div
          aria-hidden
          className="font-display text-5xl font-semibold tracking-tight text-foreground/10"
        >
          NYM
        </div>
        <div>
          <span className="font-meta text-xs uppercase tracking-[0.2em] text-accent-soft">
            NotYourManga
          </span>
          <h2 className="mt-3 font-display text-3xl font-semibold leading-tight text-foreground">
            {headline}
          </h2>
          <p className="mt-3 max-w-sm text-sm text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
    </aside>
  );
}
