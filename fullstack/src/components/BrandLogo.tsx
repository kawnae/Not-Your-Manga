import { cn } from "@/lib/utils";

type BrandLogoProps = {
  className?: string;
  size?: number;
};

export function BrandLogo({ className, size = 32 }: BrandLogoProps) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center",
        className,
      )}
      style={{ width: size, height: size }}
    >
      <img
        src="/brand/nym-logo-light.svg"
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        className="block h-full w-full object-contain dark:hidden"
      />
      <img
        src="/brand/nym-logo-dark.svg"
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        className="hidden h-full w-full object-contain dark:block"
      />
    </span>
  );
}
