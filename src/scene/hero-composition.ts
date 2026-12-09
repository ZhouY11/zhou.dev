export type HeroCompositionMode =
  'desktop' | 'tablet-portrait' | 'mobile-portrait' | 'short-viewport';

export interface HeroCompositionSpec {
  mode: HeroCompositionMode;
  viewportWidth: number;
  viewportHeight: number;
  aspect: number;
  /** Normalized screen X [0..1] from left edge */
  bhCenterX: number;
  /** Normalized screen Y [0..1] from top edge */
  bhCenterY: number;
  /** Target projected black-hole shadow core diameter in CSS pixels */
  bhCoreDiameterPx: number;
  /** Target projected shadow core diameter as a fraction of viewport height */
  bhCoreDiameterHeightFrac: number;
  /** Horizontal safe margin fraction (vw) matching CSS --hero-safe-x */
  safeMarginVw: number;
  /** Editorial block max width fraction (vw) on landscape/desktop */
  contentWidthVw: number;
}

/**
 * Resolves the active cinematic Hero composition from CSS viewport dimensions.
 * Shared across WebGL camera framing and unit tests, and mirrored 1:1 in CSS media queries.
 */
export function resolveHeroComposition(
  viewportWidth: number,
  viewportHeight: number,
): HeroCompositionSpec {
  const safeW = Number.isFinite(viewportWidth) ? Math.max(viewportWidth, 320) : 1440;
  const safeH = Number.isFinite(viewportHeight) ? Math.max(viewportHeight, 240) : 900;
  const aspect = safeW / safeH;

  // Composition D: Short / compressed viewports (mobile landscape & compressed desktop windows)
  if (safeH < 560 || (safeW >= 768 && safeH <= 650)) {
    const isUltraShort = safeH < 520;
    const bhCenterX = isUltraShort ? 0.73 : 0.69;
    const bhCenterY = isUltraShort ? 0.45 : 0.37;
    const bhCoreDiameterPx = isUltraShort
      ? Math.min(0.45 * safeH, 0.24 * safeW)
      : Math.min(0.41 * safeH, 0.3 * safeW);

    return {
      mode: 'short-viewport',
      viewportWidth: safeW,
      viewportHeight: safeH,
      aspect,
      bhCenterX,
      bhCenterY,
      bhCoreDiameterPx,
      bhCoreDiameterHeightFrac: bhCoreDiameterPx / safeH,
      safeMarginVw: isUltraShort ? 6 : 8,
      contentWidthVw: isUltraShort ? 48 : 42,
    };
  }

  // Composition C: Mobile Portrait (< 768px)
  if (safeW < 768) {
    const bhCoreDiameterPx = Math.min(0.65 * safeW, 0.3 * safeH);
    return {
      mode: 'mobile-portrait',
      viewportWidth: safeW,
      viewportHeight: safeH,
      aspect,
      bhCenterX: 0.54,
      bhCenterY: 0.27,
      bhCoreDiameterPx,
      bhCoreDiameterHeightFrac: bhCoreDiameterPx / safeH,
      safeMarginVw: 6,
      contentWidthVw: 88,
    };
  }

  // Composition B: Tablet Portrait (>= 768px and tall/square aspect)
  if (aspect < 1.05) {
    const bhCoreDiameterPx = Math.min(0.56 * safeW, 0.36 * safeH);
    return {
      mode: 'tablet-portrait',
      viewportWidth: safeW,
      viewportHeight: safeH,
      aspect,
      bhCenterX: 0.56,
      bhCenterY: 0.3,
      bhCoreDiameterPx,
      bhCoreDiameterHeightFrac: bhCoreDiameterPx / safeH,
      safeMarginVw: 7,
      contentWidthVw: 82,
    };
  }

  // Composition A: Desktop & Wide Landscape
  const bhCoreDiameterPx = Math.min(0.43 * safeH, 0.36 * safeW);
  const safeMarginVw = safeW >= 1280 ? 10 : 8.5;
  const contentWidthVw = safeW >= 1440 ? 40 : safeW >= 1280 ? 41 : 43;

  return {
    mode: 'desktop',
    viewportWidth: safeW,
    viewportHeight: safeH,
    aspect,
    bhCenterX: 0.68,
    bhCenterY: 0.38,
    bhCoreDiameterPx,
    bhCoreDiameterHeightFrac: bhCoreDiameterPx / safeH,
    safeMarginVw,
    contentWidthVw,
  };
}
