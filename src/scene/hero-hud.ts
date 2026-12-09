import type { NarrativePhase } from './timeline';

export const HERO_PHASE_LABELS: Record<NarrativePhase, string> = {
  capture: '引力捕获',
  distortion: '时空曲率',
  threshold: '临界视界',
  transit: '光晕跃迁',
  afterglow: '深空余晖',
};

export const TRANSIT_NARRATIVE_CUES: Partial<Record<NarrativePhase, string>> = {
  distortion: '引力正在弯曲周围星光的轨迹。',
  threshold: '正在迫近临界光子边界。',
  transit: '穿过视界光晕，进入更开阔的时空。',
};

export interface HeroHudMetrics {
  heroFade: number;
  heroTranslateY: number;
  heroInteractive: boolean;
  heroVisible: boolean;
  transitCaptionOpacity: number;
  transitCue: string;
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function phaseWindowEnvelope(progress: number, start: number, end: number): number {
  if (progress <= start || progress >= end) return 0;
  const u = (progress - start) / (end - start);
  return Math.sin(u * Math.PI);
}

export function computeHeroHudMetrics(progress: number, phase: NarrativePhase): HeroHudMetrics {
  const safeProgress = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  const heroFade = 1 - smoothstep01(0.03, 0.125, safeProgress);
  const heroTranslateY = (1 - heroFade) * -28;

  let transitCaptionOpacity = 0;
  if (phase === 'distortion') {
    transitCaptionOpacity = phaseWindowEnvelope(safeProgress, 0.134, 0.256);
  } else if (phase === 'threshold') {
    transitCaptionOpacity = phaseWindowEnvelope(safeProgress, 0.264, 0.371);
  } else if (phase === 'transit') {
    transitCaptionOpacity = phaseWindowEnvelope(safeProgress, 0.379, 0.474);
  }

  const transitCue = transitCaptionOpacity > 0.02 ? (TRANSIT_NARRATIVE_CUES[phase] ?? '') : '';

  return {
    heroFade,
    heroTranslateY,
    heroInteractive: heroFade > 0.2,
    heroVisible: heroFade > 0.02,
    transitCaptionOpacity,
    transitCue,
  };
}
