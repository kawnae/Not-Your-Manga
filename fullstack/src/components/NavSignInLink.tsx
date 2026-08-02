import { useLayoutEffect, useState } from "react";
import { Link } from "@tanstack/react-router";

import { cn } from "@/lib/utils";

/**
 * Survives SiteHeader remounts during client navigations. Browsers often do
 * not report :hover on a freshly mounted node under the cursor, so we keep
 * this module flag from pointerenter instead.
 */
let pointerInsideSignIn = false;

function isPrimaryClick(event: {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

/**
 * Header Sign-in control. Keeps the arrow-reveal hover pose across route
 * remounts when the pointer is still over the button after navigation.
 * Clears that pose when navigating to sign-in so returning via the logo
 * does not leave the arrow stuck open.
 */
export function NavSignInLink() {
  const [hovered, setHovered] = useState(() => pointerInsideSignIn);
  const [instant, setInstant] = useState(() => pointerInsideSignIn);

  useLayoutEffect(() => {
    if (!pointerInsideSignIn) return;
    setHovered(true);
    setInstant(true);
  }, []);

  return (
    <Link
      to="/sign-in"
      search={{
        redirect: undefined,
        error: undefined,
        message: undefined,
      }}
      className={cn(
        "nym-nav-sign-in",
        hovered && "nym-nav-sign-in--hovered",
        instant && "nym-nav-sign-in--instant",
      )}
      onPointerEnter={() => {
        const resume = pointerInsideSignIn;
        pointerInsideSignIn = true;
        setHovered(true);
        // Remount under the cursor can synthesize pointerenter — keep instant
        // so the enter animation does not replay.
        setInstant(resume);
      }}
      onPointerLeave={() => {
        pointerInsideSignIn = false;
        setHovered(false);
        setInstant(false);
      }}
      onClick={(event) => {
        if (!isPrimaryClick(event)) return;
        // Navigating to /sign-in: drop the sticky hover flag so the next
        // SiteHeader mount (e.g. logo back home) starts idle.
        pointerInsideSignIn = false;
        setHovered(false);
        setInstant(false);
      }}
    >
      <span>Sign in</span>
    </Link>
  );
}
