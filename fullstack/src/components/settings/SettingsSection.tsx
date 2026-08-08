import type { ReactNode } from "react";

import { BlurFade } from "@/components/ui/blur-fade";

export function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <BlurFade direction="up" offset={4} duration={0.18} delay={0}>
      <h1 className="font-display text-4xl font-semibold text-foreground text-wrap-balance sm:text-5xl">
        {title}
      </h1>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
        {description}
      </p>
      <div className="mt-8">{children}</div>
    </BlurFade>
  );
}
