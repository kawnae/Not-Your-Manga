import { cva, type VariantProps } from "class-variance-authority";
import { motion, useReducedMotion } from "motion/react";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

const orbitalLoaderVariants = cva("flex items-center justify-center gap-2", {
  variants: {
    messagePlacement: {
      bottom: "flex-col",
      top: "flex-col-reverse",
      right: "flex-row",
      left: "flex-row-reverse",
    },
  },
  defaultVariants: {
    messagePlacement: "bottom",
  },
});

const ringClassName =
  "border-2 border-transparent border-t-black dark:border-t-white";

export interface OrbitalLoaderProps {
  message?: string;
  /**
   * Position of the message relative to the spinner.
   * @default bottom
   */
  messagePlacement?: "top" | "bottom" | "left" | "right";
}

export function OrbitalLoader({
  className,
  message,
  messagePlacement,
  ...props
}: ComponentProps<"div"> & OrbitalLoaderProps) {
  const reduceMotion = useReducedMotion();

  return (
    <div
      className={cn(orbitalLoaderVariants({ messagePlacement }))}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={message ?? "Loading"}
    >
      <div className={cn("relative h-16 w-16", className)} {...props}>
        <motion.div
          className={cn(
            "absolute inset-0 rounded-full",
            ringClassName,
            reduceMotion && "animate-none opacity-80",
          )}
          animate={reduceMotion ? undefined : { rotate: 360 }}
          transition={
            reduceMotion
              ? undefined
              : {
                  duration: 1,
                  repeat: Number.POSITIVE_INFINITY,
                  ease: "linear",
                }
          }
        />
        <motion.div
          className={cn(
            "absolute inset-2 rounded-full",
            ringClassName,
            reduceMotion && "animate-none opacity-70",
          )}
          animate={reduceMotion ? undefined : { rotate: -360 }}
          transition={
            reduceMotion
              ? undefined
              : {
                  duration: 1.5,
                  repeat: Number.POSITIVE_INFINITY,
                  ease: "linear",
                }
          }
        />
        <motion.div
          className={cn(
            "absolute inset-4 rounded-full",
            ringClassName,
            reduceMotion && "animate-none opacity-60",
          )}
          animate={reduceMotion ? undefined : { rotate: 360 }}
          transition={
            reduceMotion
              ? undefined
              : {
                  duration: 0.8,
                  repeat: Number.POSITIVE_INFINITY,
                  ease: "linear",
                }
          }
        />
      </div>
      {message ? (
        <div className="text-sm text-muted-foreground">{message}</div>
      ) : null}
    </div>
  );
}

export type OrbitalLoaderVariantProps = VariantProps<
  typeof orbitalLoaderVariants
>;
