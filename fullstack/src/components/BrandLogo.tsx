import { cn } from "@/lib/utils";

export type BrandLogoSurface = "auto" | "light-surface" | "dark-surface";

type BrandLogoProps = {
  className?: string;
  size?: number;
  /** Controls which logo asset is shown regardless of site theme when set. */
  surface?: BrandLogoSurface;
};

export function BrandLogo({
  className,
  size = 32,
  surface = "auto",
}: BrandLogoProps) {
  const lightSrc = "/brand/nym-logo-light.svg";
  const darkSrc = "/brand/nym-logo-dark.svg";

  if (surface === "light-surface") {
    return (
      <span
        className={cn(
          "relative inline-flex shrink-0 items-center justify-center",
          className,
        )}
        style={{ width: size, height: size }}
      >
        <img
          src={lightSrc}
          alt=""
          aria-hidden="true"
          width={size}
          height={size}
          className="block h-full w-full object-contain"
        />
      </span>
    );
  }

  if (surface === "dark-surface") {
    return (
      <span
        className={cn(
          "relative inline-flex shrink-0 items-center justify-center",
          className,
        )}
        style={{ width: size, height: size }}
      >
        <img
          src={darkSrc}
          alt=""
          aria-hidden="true"
          width={size}
          height={size}
          className="block h-full w-full object-contain"
        />
      </span>
    );
  }

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center",
        className,
      )}
      style={{ width: size, height: size }}
    >
      <img
        src={lightSrc}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        className="block h-full w-full object-contain dark:hidden"
      />
      <img
        src={darkSrc}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        className="hidden h-full w-full object-contain dark:block"
      />
    </span>
  );
}
