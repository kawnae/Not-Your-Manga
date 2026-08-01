/**
 * Liquid-glass header backdrop layers.
 * Visual language adapted from `liquid-glass-background/component.tsx`
 * (LiquidGlassButton specular + rim), using live `backdrop-filter` so the
 * sticky header refracts page content when it sits underneath.
 */
export function LiquidGlassHeaderSurface() {
  return (
    <div className="nym-liquid-glass" aria-hidden>
      <span className="nym-liquid-glass__specular" />
      <span className="nym-liquid-glass__rim" />
    </div>
  );
}
