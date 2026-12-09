export type QualityTier = 'high' | 'balanced' | 'low';

export interface QualityBudget {
  tier: QualityTier;
  dprCap: number;
  particleRatio: number;
  rippleCap: number;
  pulseCap: number;
  transitOverlayEnabled: boolean;
}

export const QUALITY_BUDGETS: Record<QualityTier, QualityBudget> = {
  high: {
    tier: 'high',
    dprCap: 2.0,
    particleRatio: 1.0,
    rippleCap: 4,
    pulseCap: 144,
    transitOverlayEnabled: true,
  },
  balanced: {
    tier: 'balanced',
    dprCap: 1.25,
    particleRatio: 0.62,
    rippleCap: 2,
    pulseCap: 72,
    transitOverlayEnabled: true,
  },
  low: {
    tier: 'low',
    dprCap: 1.0,
    particleRatio: 0.35,
    rippleCap: 1,
    pulseCap: 32,
    transitOverlayEnabled: false,
  },
};

export interface AdaptiveQualityOptions {
  isSoftwareGl?: boolean;
  prefersReducedMotion?: boolean;
  forcedTier?: QualityTier | null;
}

export interface AdaptiveQualityState {
  tier: QualityTier;
  locked: boolean;
  switchCount: number;
  upgradeCount: number;
  lastSwitchMs: number;
  windowStartMs: number;
  sampleMsSum: number;
  sampleCount: number;
  avgFrameTimeMs: number;
}

export interface QualityStepResult {
  changed: boolean;
  tier: QualityTier;
  budget: QualityBudget;
  avgFrameTimeMs: number;
}

const DOWNGRADE_WINDOW_MS = 1800;
const UPGRADE_WINDOW_MS = 4500;
const DOWNGRADE_COOLDOWN_MS = 5000;
const UPGRADE_COOLDOWN_MS = 8000;
const MAX_UPGRADES_PER_SESSION = 2;

export function parseQualityQueryParam(search: string): QualityTier | null {
  if (!search) return null;
  try {
    const params = new URLSearchParams(search);
    const val = params.get('quality');
    if (val === 'high' || val === 'balanced' || val === 'low') {
      return val;
    }
  } catch {
    // Ignore malformed query string
  }
  return null;
}

export function getQualityBudget(tier: QualityTier): QualityBudget {
  return QUALITY_BUDGETS[tier];
}

export function createAdaptiveQualityState(
  options: AdaptiveQualityOptions = {},
  nowMs = 0,
): AdaptiveQualityState {
  const forced = options.forcedTier ?? null;
  const initialTier: QualityTier = forced
    ? forced
    : options.isSoftwareGl || options.prefersReducedMotion
      ? 'low'
      : 'high';

  return {
    tier: initialTier,
    locked: Boolean(forced),
    switchCount: 0,
    upgradeCount: 0,
    lastSwitchMs: nowMs,
    windowStartMs: nowMs,
    sampleMsSum: 0,
    sampleCount: 0,
    avgFrameTimeMs: initialTier === 'low' ? 33.3 : 16.7,
  };
}

/**
 * Pure frame-time adaptive controller with asymmetric hysteresis, cooldowns,
 * and an upgrade latch to prevent quality tier ping-ponging.
 */
export function stepAdaptiveQuality(
  state: AdaptiveQualityState,
  frameDtMs: number,
  nowMs: number,
): QualityStepResult {
  if (!Number.isFinite(frameDtMs) || frameDtMs <= 0) {
    return {
      changed: false,
      tier: state.tier,
      budget: QUALITY_BUDGETS[state.tier],
      avgFrameTimeMs: state.avgFrameTimeMs,
    };
  }

  // Ignore extreme outlier pauses (> 350ms) such as OS sleep or tab switch stalls
  if (frameDtMs > 350) {
    return {
      changed: false,
      tier: state.tier,
      budget: QUALITY_BUDGETS[state.tier],
      avgFrameTimeMs: state.avgFrameTimeMs,
    };
  }

  state.sampleMsSum += frameDtMs;
  state.sampleCount += 1;
  const rollingAvg = state.sampleMsSum / Math.max(state.sampleCount, 1);
  state.avgFrameTimeMs = rollingAvg;

  if (state.locked) {
    if (nowMs - state.windowStartMs >= 2000) {
      state.windowStartMs = nowMs;
      state.sampleMsSum = 0;
      state.sampleCount = 0;
    }
    return {
      changed: false,
      tier: state.tier,
      budget: QUALITY_BUDGETS[state.tier],
      avgFrameTimeMs: rollingAvg,
    };
  }

  const windowElapsed = nowMs - state.windowStartMs;
  const sinceSwitch = nowMs - state.lastSwitchMs;

  if (
    windowElapsed >= DOWNGRADE_WINDOW_MS &&
    sinceSwitch >= DOWNGRADE_COOLDOWN_MS &&
    state.sampleCount >= 18
  ) {
    if (state.tier === 'high' && rollingAvg > 22.5) {
      state.tier = 'balanced';
      state.switchCount += 1;
      state.lastSwitchMs = nowMs;
      state.windowStartMs = nowMs;
      state.sampleMsSum = 0;
      state.sampleCount = 0;
      return {
        changed: true,
        tier: state.tier,
        budget: QUALITY_BUDGETS[state.tier],
        avgFrameTimeMs: rollingAvg,
      };
    }

    if (state.tier === 'balanced' && rollingAvg > 32.0) {
      state.tier = 'low';
      state.switchCount += 1;
      state.lastSwitchMs = nowMs;
      state.windowStartMs = nowMs;
      state.sampleMsSum = 0;
      state.sampleCount = 0;
      return {
        changed: true,
        tier: state.tier,
        budget: QUALITY_BUDGETS[state.tier],
        avgFrameTimeMs: rollingAvg,
      };
    }
  }

  if (
    windowElapsed >= UPGRADE_WINDOW_MS &&
    sinceSwitch >= UPGRADE_COOLDOWN_MS &&
    state.sampleCount >= 60 &&
    state.upgradeCount < MAX_UPGRADES_PER_SESSION
  ) {
    if (state.tier === 'low' && rollingAvg < 17.0) {
      state.tier = 'balanced';
      state.switchCount += 1;
      state.upgradeCount += 1;
      state.lastSwitchMs = nowMs;
      state.windowStartMs = nowMs;
      state.sampleMsSum = 0;
      state.sampleCount = 0;
      return {
        changed: true,
        tier: state.tier,
        budget: QUALITY_BUDGETS[state.tier],
        avgFrameTimeMs: rollingAvg,
      };
    }

    if (state.tier === 'balanced' && rollingAvg < 14.5) {
      state.tier = 'high';
      state.switchCount += 1;
      state.upgradeCount += 1;
      state.lastSwitchMs = nowMs;
      state.windowStartMs = nowMs;
      state.sampleMsSum = 0;
      state.sampleCount = 0;
      return {
        changed: true,
        tier: state.tier,
        budget: QUALITY_BUDGETS[state.tier],
        avgFrameTimeMs: rollingAvg,
      };
    }
  }

  // Keep rolling window bounded when steady without switching
  if (windowElapsed >= 6000) {
    state.windowStartMs = nowMs;
    state.sampleMsSum = rollingAvg * 12;
    state.sampleCount = 12;
  }

  return {
    changed: false,
    tier: state.tier,
    budget: QUALITY_BUDGETS[state.tier],
    avgFrameTimeMs: rollingAvg,
  };
}
