import { type ReactNode, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

const EXIT_MS = 300;

export type CookieBannerProps = {
  message?: ReactNode;
  acceptText?: string;
  declineText?: string;
  className?: string;
  position?: "top" | "bottom";
  /** Called when Accept is pressed. */
  onAccept?: () => void;
  /** Called when Decline is pressed. */
  onDecline?: () => void;
  /** When false, the banner stays hidden (e.g. consent already stored). */
  open?: boolean;
};

/**
 * Layout/animation from arunachalam/cookie-banner (21st.dev):
 * centered floating card, slide+fade via tw-animate-css.
 */
export function CookieBanner({
  message = "We use cookies to improve your experience. By using our site, you accept cookies.",
  acceptText = "Accept",
  declineText = "Decline",
  className,
  position = "bottom",
  onAccept,
  onDecline,
  open = true,
}: CookieBannerProps) {
  const [mounted, setMounted] = useState(false);
  const [entered, setEntered] = useState(false);
  const [exiting, setExiting] = useState(false);
  const exitTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      setMounted(false);
      setEntered(false);
      setExiting(false);
      return;
    }

    setExiting(false);
    setMounted(true);
    // First paint: opacity-0 resting state, then animate-in on the next frame.
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    return () => {
      if (exitTimer.current !== null) window.clearTimeout(exitTimer.current);
    };
  }, []);

  function closeWithExit(action: "accept" | "decline") {
    if (action === "accept") onAccept?.();
    else onDecline?.();
    setExiting(true);
    setEntered(false);
    if (exitTimer.current !== null) window.clearTimeout(exitTimer.current);
    exitTimer.current = window.setTimeout(() => {
      setMounted(false);
      setExiting(false);
    }, EXIT_MS);
  }

  if (!mounted) return null;

  const slideIn =
    position === "top" ? "slide-in-from-top-8" : "slide-in-from-bottom-8";
  const slideOut =
    position === "top" ? "slide-out-to-top-8" : "slide-out-to-bottom-8";

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Cookie consent"
      aria-labelledby="cookie-banner-message"
      className={cn(
        "fixed left-1/2 z-[60] w-[95%] max-w-lg -translate-x-1/2",
        position === "top" ? "top-4" : "bottom-4",
      )}
    >
      <div
        className={cn(
          // Black/white surface like the 21st preview; Accept stays brand green.
          "flex flex-col items-center gap-3 rounded-lg border p-4 shadow-lg sm:flex-row",
          "border-black/10 bg-white text-neutral-900",
          "dark:border-white/10 dark:bg-[#18181B] dark:text-white",
          // Resting pre-enter frame (no animate-out — that caused the load glitch).
          !entered && !exiting && "opacity-0",
          entered &&
            !exiting &&
            cn("animate-in fade-in", slideIn, "duration-300 ease-out"),
          exiting &&
            cn(
              "animate-out fill-mode-forwards fade-out",
              slideOut,
              "duration-300 ease-out",
            ),
          className,
        )}
      >
        <p
          id="cookie-banner-message"
          className="flex-1 text-sm leading-relaxed"
        >
          {message}
        </p>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => closeWithExit("decline")}
            className={cn(
              "cursor-pointer rounded-md border px-3 py-1.5 text-sm transition-colors duration-200",
              "border-black/10 bg-neutral-100 text-neutral-700 hover:bg-neutral-200",
              "dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15",
            )}
          >
            {declineText}
          </button>
          <button
            type="button"
            onClick={() => closeWithExit("accept")}
            className="cursor-pointer rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-white transition-colors duration-200 hover:opacity-90"
          >
            {acceptText}
          </button>
        </div>
      </div>
    </div>
  );
}
