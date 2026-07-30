import { BrandLogo } from "./BrandLogo";
import { BrandWordmark } from "./BrandWordmark";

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
        className="absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,color-mix(in_oklab,var(--accent)_35%,transparent),transparent_42%),radial-gradient(circle_at_85%_10%,color-mix(in_oklab,var(--accent)_20%,transparent),transparent_38%),linear-gradient(165deg,var(--surface),var(--background))]"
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
        <div aria-hidden className="opacity-10">
          <BrandLogo size={72} />
        </div>

        <div>
          <BrandWordmark className="text-xl text-accent-soft" />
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
