export const PUBLIC_DOCUMENT_LOADER_LABEL = "Loading NotYourManga";
export const PUBLIC_DOCUMENT_LOADER_BRAND_NAME = "NotYourManga";
export const PUBLIC_DOCUMENT_LOADER_FAILSAFE_MS = 7000;
export const PUBLIC_DOCUMENT_LOADER_MIN_VISIBLE_MS = 900;
export const PUBLIC_DOCUMENT_LOADER_MIN_VISIBLE_REDUCED_MS = 350;
export const PUBLIC_DOCUMENT_LOADER_REVEAL_DURATION_MS = 650;
export const PUBLIC_DOCUMENT_LOADER_REVEAL_DURATION_REDUCED_MS = 220;
export const PUBLIC_DOCUMENT_LOADER_REVEAL_STAGGER_MS = 120;
export const PUBLIC_DOCUMENT_LOADER_REVEAL_STAGGER_REDUCED_MS = 40;
export const PUBLIC_DOCUMENT_LOADER_REVEAL_EASING =
  "cubic-bezier(0.65, 0.05, 0.36, 1)";
/** Exact loader brand fill green. */
export const PUBLIC_DOCUMENT_LOADER_FILL_COLOR = "#2F9E7F";

export type PublicDocumentLoaderPhase = "loading" | "revealing" | "hidden";

/**
 * Full-document loader eligibility. Query and hash are ignored by callers —
 * only the pathname is considered, and it must be exactly `/`.
 */
export function shouldShowPublicDocumentLoader(pathname: string): boolean {
  return pathname === "/";
}

export function buildPreservedRouteUrl(
  pathname: string,
  search = "",
  hash = "",
): string {
  return `${pathname}${search}${hash}`;
}

export function shouldRenderPublicDocumentLoader(
  pathname: string,
  visible: boolean,
): boolean {
  return visible && shouldShowPublicDocumentLoader(pathname);
}

export function getNextLoaderProgress(current: number, target: number): number {
  if (current >= target) return current;

  const remaining = target - current;
  const stepFloor = target >= 100 ? 4 : target >= 95 ? 1 : target >= 85 ? 2 : 3;
  return Math.min(
    target,
    current + Math.max(stepFloor, Math.ceil(remaining * 0.18)),
  );
}

export function getRevealTiming(reducedMotion: boolean): {
  durationMs: number;
  staggerMs: number;
  totalMs: number;
  easing: string;
} {
  const durationMs = reducedMotion
    ? PUBLIC_DOCUMENT_LOADER_REVEAL_DURATION_REDUCED_MS
    : PUBLIC_DOCUMENT_LOADER_REVEAL_DURATION_MS;
  const staggerMs = reducedMotion
    ? PUBLIC_DOCUMENT_LOADER_REVEAL_STAGGER_REDUCED_MS
    : PUBLIC_DOCUMENT_LOADER_REVEAL_STAGGER_MS;

  return {
    durationMs,
    staggerMs,
    totalMs: durationMs + staggerMs * 2,
    easing: PUBLIC_DOCUMENT_LOADER_REVEAL_EASING,
  };
}

/**
 * Clip-path polygon that reveals the green fill from the bottom upward.
 * `wavePhase` adds a restrained horizontal undulation around the progress edge.
 */
export function buildLoaderFillClipPath(
  progress: number,
  wavePhase = 0,
  options: { reducedMotion?: boolean; waveAmplitude?: number } = {},
): string {
  const fill = Math.max(0, Math.min(100, progress));

  if (fill <= 0) {
    return "polygon(0% 100%, 100% 100%, 100% 100%, 0% 100%)";
  }

  const top = 100 - fill;
  const amplitude =
    options.reducedMotion || fill >= 100 ? 0 : (options.waveAmplitude ?? 1.6);
  const steps = 16;
  const edgePoints: string[] = [];

  for (let index = 0; index <= steps; index += 1) {
    const x = (index / steps) * 100;
    const wave =
      amplitude === 0
        ? 0
        : Math.sin((index / steps) * Math.PI * 2 + wavePhase) * amplitude;
    const y = Math.max(0, Math.min(100, top + wave));
    edgePoints.push(`${x.toFixed(3)}% ${y.toFixed(3)}%`);
  }

  return `polygon(0% 100%, ${edgePoints.join(", ")}, 100% 100%)`;
}

export function isLoaderInteractionBlocked(
  phase: PublicDocumentLoaderPhase,
): boolean {
  return phase !== "hidden";
}
