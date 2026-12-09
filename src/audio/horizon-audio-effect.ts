import { clamp01, smootherstep } from '../scene/timeline';

export interface HorizonAudioEffect {
  /** Normalized stillness effect strength in [0, 1]. Strongest in Phase 03, easing off in Phase 04. */
  intensity: number;
  /** Lowpass filter cutoff frequency in Hz (20000 Hz when clear -> 620 Hz at peak Phase 03 stillness). */
  lowpassCutoffHz: number;
  /** Filter Q factor softened slightly during immersion to prevent harsh resonance. */
  lowpassQ: number;
  /** Gentle volume multiplier (1.0 when clear -> 0.48 at peak Phase 03 stillness). */
  gainMultiplier: number;
}

export const CLEAR_LOWPASS_HZ = 20000;
export const STILLNESS_MIN_LOWPASS_HZ = 620;
export const STILLNESS_MIN_GAIN = 0.48;

/**
 * Computes the black-hole crossing stillness effect for background audio across
 * Phases 03 (`threshold`: 0.21..0.34) and 04 (`transit`: 0.34..0.48):
 * - Smoothly rises entering Phase 03 and reaches full stillness inside Phase 03.
 * - Starts easing off near the Phase 03 -> 04 handoff and fades completely by Phase 05.
 */
export function computeHorizonAudioEffect(rawProgress: number): HorizonAudioEffect {
  const t = Number.isFinite(rawProgress) ? clamp01(rawProgress) : 0;

  // Rise smoothly entering Phase 03 (t ~ 0.18..0.27), hold strong in Phase 03,
  // then progressively release from Phase 03 tail into Phase 04 (t ~ 0.33..0.47).
  const rise = smootherstep(0.18, 0.27, t);
  const release = 1 - smootherstep(0.33, 0.47, t);
  const intensity = clamp01(rise * release);

  // Perceptually uniform logarithmic frequency sweep across octaves
  const lowpassCutoffHz =
    CLEAR_LOWPASS_HZ * Math.pow(STILLNESS_MIN_LOWPASS_HZ / CLEAR_LOWPASS_HZ, intensity);

  const lowpassQ = 0.707 - 0.15 * intensity;
  const gainMultiplier = 1 - (1 - STILLNESS_MIN_GAIN) * intensity;

  return {
    intensity,
    lowpassCutoffHz,
    lowpassQ,
    gainMultiplier,
  };
}
