export interface ViewportDimensions {
  width: number;
  height: number;
}

export interface ViewportResolutionResult extends ViewportDimensions {
  changed: boolean;
}

export interface ViewportPlatformSignals {
  isCoarsePointer: boolean;
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
}

/**
 * Maximum vertical-only resize delta (in CSS px) on touch/mobile browsers
 * treated as Safari/mobile browser chrome (top address bar / bottom toolbar)
 * collapsing or expanding during scroll rather than a real layout resize.
 */
export const COARSE_VERTICAL_TOOLBAR_TOLERANCE_PX = 220;

function sanitizeDimension(value: number, fallback: number): number {
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.max(Math.round(value), 1);
}

/**
 * Detects touch-first phones/tablets as well as iPadOS Safari paired with
 * a Magic Keyboard / trackpad (where `pointer: coarse` is false yet Safari
 * still collapses its top bar on scroll), without locking Windows/desktop mice.
 */
export function isTouchChromeViewport(signals: ViewportPlatformSignals): boolean {
  if (signals.isCoarsePointer) return true;
  if (/iPhone|iPad|iPod/i.test(signals.userAgent)) return true;
  if (signals.platform === 'MacIntel' && signals.maxTouchPoints > 1) return true;
  return false;
}

export function readBrowserTouchChromeFlag(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  return isTouchChromeViewport({
    isCoarsePointer: window.matchMedia('(pointer: coarse)').matches,
    userAgent: navigator.userAgent || '',
    platform: navigator.platform || '',
    maxTouchPoints: navigator.maxTouchPoints || 0,
  });
}

/**
 * Stabilizes viewport dimensions used by scroll/WebGL stages against iOS / iPadOS
 * Safari scroll-start toolbar collapses while keeping orientation changes,
 * iPad Split View, and desktop window resizes immediately responsive.
 */
export function resolveNextViewportDimensions(
  current: ViewportDimensions,
  measured: ViewportDimensions,
  isTouchChrome: boolean,
): ViewportResolutionResult {
  const curW = sanitizeDimension(current.width, 1440);
  const curH = sanitizeDimension(current.height, 900);
  const nextW = sanitizeDimension(measured.width, curW);
  const nextH = sanitizeDimension(measured.height, curH);

  const deltaW = Math.abs(nextW - curW);
  const deltaH = Math.abs(nextH - curH);

  if (deltaW === 0 && deltaH === 0) {
    return { width: curW, height: curH, changed: false };
  }

  if (isTouchChrome) {
    const isVerticalOnlyToolbarChurn =
      deltaW <= 1 && deltaH <= COARSE_VERTICAL_TOOLBAR_TOLERANCE_PX;
    if (isVerticalOnlyToolbarChurn) {
      return { width: curW, height: curH, changed: false };
    }
  }

  return { width: nextW, height: nextH, changed: true };
}
