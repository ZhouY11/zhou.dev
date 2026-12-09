import type { NarrativePhase } from '@/scene/timeline';

import { useEffect, useState } from 'react';

import { computeHeroHudMetrics, HERO_PHASE_LABELS, TRANSIT_NARRATIVE_CUES } from '@/scene/hero-hud';

interface PhaseEventDetail {
  phase: NarrativePhase;
  phaseIndex: number;
  phaseLabel: string;
  progress: number;
}

export default function HeroNarrativeHud() {
  const [phaseInfo, setPhaseInfo] = useState<{
    phase: NarrativePhase;
    phaseIndex: number;
    phaseLabel: string;
  }>({
    phase: 'capture',
    phaseIndex: 1,
    phaseLabel: HERO_PHASE_LABELS.capture,
  });

  useEffect(() => {
    const syncOnce = (progress: number, phase: NarrativePhase) => {
      const metrics = computeHeroHudMetrics(progress, phase);
      const editorial = document.querySelector<HTMLElement>('[data-hero-editorial]');
      if (editorial) {
        editorial.style.opacity = metrics.heroFade.toFixed(4);
        editorial.style.visibility = metrics.heroVisible ? 'visible' : 'hidden';
        editorial.style.pointerEvents = metrics.heroInteractive ? 'auto' : 'none';
        editorial.style.transform = `translate3d(0, ${metrics.heroTranslateY.toFixed(2)}px, 0)`;
      }
      const scrim = document.querySelector<HTMLElement>('.hero-editorial-scrim');
      if (scrim) {
        scrim.style.opacity = metrics.heroFade.toFixed(4);
      }
      const caption = document.querySelector<HTMLElement>('[data-testid="hero-transit-caption"]');
      if (caption) {
        caption.dataset.hydrated = 'true';
        caption.style.opacity = (metrics.transitCue ? metrics.transitCaptionOpacity : 0).toFixed(4);
      }
    };

    const onPhaseUpdate = (e: Event) => {
      const detail = (e as CustomEvent<PhaseEventDetail>).detail;
      if (!detail) return;
      setPhaseInfo((prev) =>
        prev.phase === detail.phase && prev.phaseIndex === detail.phaseIndex
          ? prev
          : {
              phase: detail.phase,
              phaseIndex: detail.phaseIndex,
              phaseLabel: detail.phaseLabel,
            },
      );
    };

    const initialPhase =
      (document.documentElement.dataset.narrativePhase as NarrativePhase | undefined) ?? 'capture';
    const rawProgress = parseFloat(document.documentElement.dataset.scrollProgress || '0');
    syncOnce(Number.isFinite(rawProgress) ? rawProgress : 0, initialPhase);

    window.addEventListener('blackhole:phase', onPhaseUpdate);
    return () => window.removeEventListener('blackhole:phase', onPhaseUpdate);
  }, []);

  const cueText = TRANSIT_NARRATIVE_CUES[phaseInfo.phase] ?? '';

  return (
    <>
      <div
        className="hero-phase-hud font-mono-tabular shrink-0 text-xs text-fg-muted"
        data-testid="hero-phase-indicator"
      >
        <div className="hero-phase-hud-stack">
          <span className="tracking-wider text-fg">0{phaseInfo.phaseIndex} / 05</span>
          <span className="text-fg-muted">
            {HERO_PHASE_LABELS[phaseInfo.phase] ?? phaseInfo.phaseLabel}
          </span>
        </div>
        <span className="hero-interaction-cue font-sans text-[11px] tracking-wide text-fg-subtle/80">
          移动鼠标折射时空 · 点击触发引力涟漪
        </span>
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 bottom-10 flex justify-center px-5 opacity-0 will-change-[opacity] sm:bottom-14"
        aria-hidden={!cueText}
        data-testid="hero-transit-caption"
      >
        <p className="text-center font-heading text-sm tracking-wide text-fg/85 sm:text-base">
          {cueText}
        </p>
      </div>
    </>
  );
}
