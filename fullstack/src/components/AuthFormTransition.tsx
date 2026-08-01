import { Link, useNavigate } from "@tanstack/react-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";

import { cn } from "@/lib/utils";

const EXIT_MS = 180;
const EXIT_MS_REDUCED = 0;

type Phase = "rest" | "enter" | "exit";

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

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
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
 * Animates the central auth form on enter/exit when switching between
 * `/sign-in` and `/sign-up`. Logo, theme toggle, and page shell stay fixed.
 */
export function AuthFormTransition({
  children,
  className,
}: AuthFormTransitionProps) {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>("rest");
  const exitingRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (!pendingAuthFormEnter) return;
    if (prefersReducedMotion()) {
      pendingAuthFormEnter = false;
      return;
    }

    setPhase("enter");

    let cancelled = false;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        if (cancelled) return;
        pendingAuthFormEnter = false;
        setPhase("rest");
      });
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current != null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, []);

  const navigateWithExit = useCallback(
    (target: NavigateTarget) => {
      if (exitingRef.current) return;
      exitingRef.current = true;

      const reduced = prefersReducedMotion();
      const delay = reduced ? EXIT_MS_REDUCED : EXIT_MS;

      requestAuthFormEnter();

      if (reduced || delay <= 0) {
        if (target.to === "/sign-up") {
          void navigate({ to: "/sign-up" });
        } else {
          void navigate({
            to: "/sign-in",
            search: target.search ?? EMPTY_SIGN_IN_SEARCH,
          });
        }
        return;
      }

      setPhase("exit");
      exitTimerRef.current = window.setTimeout(() => {
        exitTimerRef.current = null;
        if (target.to === "/sign-up") {
          void navigate({ to: "/sign-up" });
        } else {
          void navigate({
            to: "/sign-in",
            search: target.search ?? EMPTY_SIGN_IN_SEARCH,
          });
        }
      }, delay);
    },
    [navigate],
  );

  const value: AuthTransitionContextValue = {
    navigateWithExit,
    isExiting: phase === "exit",
  };

  return (
    <AuthTransitionContext.Provider value={value}>
      <div
        className={cn(
          "nym-auth-form-transition",
          phase === "enter" && "nym-auth-form-transition--enter",
          phase === "exit" && "nym-auth-form-transition--exit",
          phase === "rest" && "nym-auth-form-transition--rest",
          className,
        )}
      >
        {children}
      </div>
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
