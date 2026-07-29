import { cn } from "@/lib/utils";

export const BRAND_WORDMARK_TEXT = "NotYourManga";

type BrandWordmarkProps = {
  className?: string;
  /**
   * Decorative wordmarks sit beside an accessible name (e.g. a home link
   * `aria-label`). Default keeps the text available to assistive tech.
   */
  decorative?: boolean;
  /**
   * Optical vertical nudge when the wordmark sits beside the NYM logo.
   * Leave off for standalone wordmarks.
   */
  lockup?: boolean;
};

export function BrandWordmark({
  className,
  decorative = false,
  lockup = false,
}: BrandWordmarkProps) {
  return (
    <span
      className={cn(
        "nym-brand-wordmark font-brand",
        lockup && "nym-brand-wordmark--lockup",
        className,
      )}
      aria-hidden={decorative ? true : undefined}
    >
      {BRAND_WORDMARK_TEXT}
    </span>
  );
}
