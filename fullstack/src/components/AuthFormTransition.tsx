import { Link, useNavigate } from "@tanstack/react-router";
import { useReducedMotion } from "motion/react";
import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";

import { BlurFade } from "@/components/ui/blur-fade";
import { cn } from "@/lib/utils";

const AUTH_BLUR_DURATION_S = 0.18;

type AuthSiblingPath = "/sign-in" | "/sign-up";

type SignInSearch = {
  redirect: string | undefined;
  error: string | undefined;
  message: string | undefined;
};

type NavigateTarget =
  { to: "/sign-up" } | { to: "/sign-in"; search?: SignInSearch };

type AuthTransitionContextValue = {
  navigateWithExit: (target: NavigateTarget) => void;
  isExiting: boolean;
};

const AuthTransitionContext = createContext<AuthTransitionContextValue | null>(
  null,
);

const EMPTY_SIGN_IN_SEARCH: SignInSearch = {
  redirect: undefined,
  error: undefined,
  message: undefined,
};

/** Set by the outgoing page so the incoming auth form can enter-animate. */
let pendingAuthFormEnter = false;

function requestAuthFormEnter(): void {
  pendingAuthFormEnter = true;
}

function useAuthTransition(): AuthTransitionContextValue {
  const ctx = useContext(AuthTransitionContext);
  if (!ctx) {
    throw new Error(
      "AuthTransitionLink must be used within AuthFormTransition.",
    );
  }
  return ctx;
}

type AuthFormTransitionProps = {
  children: ReactNode;
  className?: string;
};

/**
 * Blur-fades the central auth form when switching between `/sign-in` and
 * `/sign-up`. Logo, theme toggle, and page shell stay fixed.
 */
export function AuthFormTransition({
  children,
  className,
}: AuthFormTransitionProps) {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [exiting, setExiting] = useState(false);
  const exitingRef = useRef(false);
  const pendingTargetRef = useRef<NavigateTarget | null>(null);

  const [enterFromHidden] = useState(() => {
    if (typeof window === "undefined") return false;
    if (pendingAuthFormEnter) {
      pendingAuthFormEnter = false;
      try {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          return false;
        }
      } catch {
        return false;
      }
      return true;
    }
    return false;
  });

  const go = useCallback(
    (target: NavigateTarget) => {
      if (target.to === "/sign-up") {
        void navigate({ to: "/sign-up" });
        return;
      }
      void navigate({
        to: "/sign-in",
        search: target.search ?? EMPTY_SIGN_IN_SEARCH,
      });
    },
    [navigate],
  );

  const navigateWithExit = useCallback(
    (target: NavigateTarget) => {
      if (exitingRef.current) return;
      exitingRef.current = true;
      requestAuthFormEnter();

      if (reduceMotion) {
        go(target);
        return;
      }

      pendingTargetRef.current = target;
      setExiting(true);
    },
    [go, reduceMotion],
  );

  const value: AuthTransitionContextValue = {
    navigateWithExit,
    isExiting: exiting,
  };

  return (
    <AuthTransitionContext.Provider value={value}>
      <BlurFade
        direction="up"
        offset={4}
        duration={AUTH_BLUR_DURATION_S}
        delay={0}
        initial={enterFromHidden ? "hidden" : false}
        animate={exiting ? "hidden" : "visible"}
        onAnimationComplete={() => {
          const target = pendingTargetRef.current;
          if (!target) return;
          pendingTargetRef.current = null;
          go(target);
        }}
        className={cn(className)}
      >
        {children}
      </BlurFade>
    </AuthTransitionContext.Provider>
  );
}

type AuthTransitionLinkProps = {
  to: AuthSiblingPath;
  search?: SignInSearch;
  className?: string;
  children: ReactNode;
};

/**
 * Auth sibling link that plays the form exit animation before navigating.
 * Modified clicks (new tab, etc.) keep default Link behaviour.
 */
export function AuthTransitionLink({
  to,
  search,
  className,
  children,
}: AuthTransitionLinkProps) {
  const { navigateWithExit, isExiting } = useAuthTransition();

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    event.preventDefault();
    if (isExiting) return;

    if (to === "/sign-up") {
      navigateWithExit({ to: "/sign-up" });
    } else {
      navigateWithExit({ to: "/sign-in", search });
    }
  }

  if (to === "/sign-up") {
    return (
      <Link to="/sign-up" className={className} onClick={handleClick}>
        {children}
      </Link>
    );
  }

  return (
    <Link
      to="/sign-in"
      search={search ?? EMPTY_SIGN_IN_SEARCH}
      className={className}
      onClick={handleClick}
    >
      {children}
    </Link>
  );
}
