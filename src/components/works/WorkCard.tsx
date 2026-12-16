import type { WorkSummary } from '@/types/work';

import { ArrowUpRight } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import BlurHeading from '@/components/shared/BlurHeading';
import DecodeLabel from '@/components/shared/DecodeLabel';
import GlassCard from '@/components/shared/GlassCard';
import SiteMagnet from '@/components/shared/SiteMagnet';
import {
  clamp01,
  computeUnifiedWorkProgress,
  computeWorkTransform,
  damp,
  type WorkSpatialTransform,
} from '@/scene/timeline';
import { readBrowserTouchChromeFlag, resolveNextViewportDimensions } from '@/scene/viewport-lock';

interface SlotRefs {
  article: HTMLElement | null;
  visual: HTMLDivElement | null;
  panel: HTMLDivElement | null;
  tilt: { rx: number; ry: number };
  targetTilt: { rx: number; ry: number };
  latestTf: WorkSpatialTransform | null;
}

interface Props {
  works: WorkSummary[];
}

// The pinned stage needs room for the header, the full panel and its links.
const STAGE_MEDIA =
  '(min-width: 64rem) and (min-height: 48rem) and (prefers-reduced-motion: no-preference)';

function subscribeStage(onChange: () => void) {
  const media = window.matchMedia(STAGE_MEDIA);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

const canAnimateStage = () => window.matchMedia(STAGE_MEDIA).matches;
const renderStaticStage = () => false;

export default function WorkCard({ works }: Props) {
  const animated = useSyncExternalStore(subscribeStage, canAnimateStage, renderStaticStage);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const stableViewportRef = useRef({ width: 1440, height: 900 });
  const [activeIndex, setActiveIndex] = useState(0);
  const wakeTickerRef = useRef<() => void>(() => {});
  const syncScrollRef = useRef<() => void>(() => {});

  const slotRefs = useRef<SlotRefs[]>(
    works.map(() => ({
      article: null,
      visual: null,
      panel: null,
      tilt: { rx: 0, ry: 0 },
      targetTilt: { rx: 0, ry: 0 },
      latestTf: null,
    })),
  );

  const scrollToWork = (targetIndex: number, behavior: ScrollBehavior = 'smooth') => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    if (!animated) {
      slotRefs.current[targetIndex]?.article?.scrollIntoView({
        behavior: 'instant',
        block: 'center',
      });
      return;
    }

    const rect = stageEl.getBoundingClientRect();
    const vh = Math.max(stableViewportRef.current.height || window.innerHeight, 1);
    const rectTop0 = rect.top + window.scrollY;
    const startY = vh * 0.45;
    const endY = -Math.max(rect.height - vh, vh);
    const uTarget =
      works.length <= 1
        ? 0.52
        : clamp01(
            targetIndex * ((1 - WINDOW_SPAN) / Math.max(works.length - 1, 1)) + 0.52 * WINDOW_SPAN,
          );
    const targetScrollY = rectTop0 - startY + uTarget * (startY - endY);
    window.scrollTo({ top: Math.max(0, targetScrollY), behavior });
    if (behavior === 'instant') syncScrollRef.current();
  };

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    for (let i = 0; i < works.length; i++) {
      if (!slotRefs.current[i]) {
        slotRefs.current[i] = {
          article: null,
          visual: null,
          panel: null,
          tilt: { rx: 0, ry: 0 },
          targetTilt: { rx: 0, ry: 0 },
          latestTf: null,
        };
      }
    }
    if (slotRefs.current.length > works.length) {
      slotRefs.current.length = works.length;
    }

    stableViewportRef.current = {
      width: Math.max(Math.round(window.innerWidth), 1),
      height: Math.max(Math.round(window.innerHeight), 1),
    };

    const computeRawStageProgress = () => {
      const rect = stageEl.getBoundingClientRect();
      const vh = Math.max(stableViewportRef.current.height, 1);
      const startY = vh * 0.45;
      const endY = -Math.max(rect.height - vh, vh);
      return clamp01((startY - rect.top) / Math.max(startY - endY, 1));
    };

    let targetProgress = computeRawStageProgress();
    let smoothProgress = targetProgress;
    let rafId = 0;
    let lastTime: number | null = null;
    let lastActiveReported = 0;

    const renderSlots = (progress: number) => {
      const slots = slotRefs.current;

      if (!animated) {
        slots.forEach((slot) => {
          if (slot.article) {
            slot.article.style.zIndex = '';
            slot.article.style.pointerEvents = 'auto';
          }
          if (slot.visual) {
            slot.visual.style.transform = 'none';
            slot.visual.style.opacity = '1';
          }
          if (slot.panel) {
            slot.panel.style.transform = 'none';
            slot.panel.style.opacity = '1';
            slot.panel.style.pointerEvents = 'auto';
          }
        });
        return;
      }

      let dominantIdx = 0;
      let dominantScore = -1;

      slots.forEach((slot, index) => {
        const localProgress = computeUnifiedWorkProgress(progress, index, works.length);
        const tf = computeWorkTransform(localProgress, index);
        slot.latestTf = tf;

        const dominance = tf.visualOpacity + tf.panelOpacity;
        if (dominance > dominantScore) {
          dominantScore = dominance;
          dominantIdx = index;
        }

        if (slot.article) {
          slot.article.style.zIndex = tf.isInteractive ? '20' : dominance > 0.02 ? '10' : '1';
          slot.article.style.pointerEvents = tf.isInteractive ? 'auto' : 'none';
        }

        if (slot.visual) {
          slot.visual.style.transform = `perspective(960px) translate3d(${tf.visualX.toFixed(1)}px, ${tf.visualY.toFixed(1)}px, ${tf.visualZ.toFixed(1)}px) rotateX(${(tf.visualRotateX + slot.tilt.rx).toFixed(2)}deg) rotateY(${(tf.visualRotateY + slot.tilt.ry).toFixed(2)}deg) scale(${tf.visualScale.toFixed(3)})`;
          slot.visual.style.opacity = tf.visualOpacity.toFixed(3);
        }

        if (slot.panel) {
          slot.panel.style.transform = `translate3d(${tf.panelX.toFixed(1)}px, ${tf.panelY.toFixed(1)}px, 0px) scale(${tf.panelScale.toFixed(3)})`;
          slot.panel.style.opacity = tf.panelOpacity.toFixed(3);
          slot.panel.style.pointerEvents = tf.isInteractive ? 'auto' : 'none';
        }
      });

      if (dominantIdx !== lastActiveReported) {
        lastActiveReported = dominantIdx;
        setActiveIndex(dominantIdx);
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      // The first frame after waking establishes the animation clock.
      const dt = lastTime === null ? 0 : Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.05);
      lastTime = now;

      if (!animated) {
        renderSlots(targetProgress);
        return;
      }

      // Unified exponential damping eliminates wheel-notch stepping & decouples zero-dead-zone flow
      smoothProgress = damp(smoothProgress, targetProgress, 11.5, dt);

      let tiltPending = false;
      const slots = slotRefs.current;
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        slot.tilt.rx = damp(slot.tilt.rx, slot.targetTilt.rx, 13, dt);
        slot.tilt.ry = damp(slot.tilt.ry, slot.targetTilt.ry, 13, dt);
        if (
          Math.abs(slot.tilt.rx - slot.targetTilt.rx) > 0.015 ||
          Math.abs(slot.tilt.ry - slot.targetTilt.ry) > 0.015
        ) {
          tiltPending = true;
        }
      }

      const scrollDelta = Math.abs(smoothProgress - targetProgress);
      if (scrollDelta < 0.00025) {
        smoothProgress = targetProgress;
      }

      renderSlots(smoothProgress);

      if (scrollDelta >= 0.00025 || tiltPending) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const wakeTicker = () => {
      if (!rafId) {
        lastTime = null;
        rafId = requestAnimationFrame(tick);
      }
    };
    wakeTickerRef.current = wakeTicker;

    const onScroll = () => {
      targetProgress = computeRawStageProgress();
      wakeTicker();
    };

    const syncScroll = () => {
      targetProgress = computeRawStageProgress();
      smoothProgress = targetProgress;
      renderSlots(smoothProgress);
    };
    syncScrollRef.current = syncScroll;

    const onResize = () => {
      const next = resolveNextViewportDimensions(
        stableViewportRef.current,
        { width: window.innerWidth, height: window.innerHeight },
        readBrowserTouchChromeFlag(),
      );
      if (!next.changed) return;
      stableViewportRef.current = { width: next.width, height: next.height };
      syncScroll();
    };

    renderSlots(smoothProgress);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [animated, works.length]);

  if (works.length === 0) return null;

  return (
    /* Unified Continuous Exhibition Runway */
    <div
      ref={stageRef}
      data-pinned={animated || undefined}
      className={
        animated ? (works.length <= 1 ? 'relative h-[185svh]' : 'relative h-[380svh]') : 'relative'
      }
    >
      <div
        className={
          animated
            ? 'sticky top-0 flex h-svh flex-col justify-between overflow-x-clip pt-20 pb-6'
            : undefined
        }
      >
        {/* Header pinned cleanly inside the top of the sticky stage on desktop */}
        <div className="mx-auto flex w-full max-w-6xl shrink-0 flex-col justify-between gap-4 px-5 sm:px-8 lg:flex-row lg:items-end">
          <div>
            <p className="font-mono-tabular mb-2 text-xs text-fg-muted">
              <DecodeLabel text="THE PLAYGROUND" />
            </p>
            <BlurHeading
              id="works-heading"
              text="灵感不止于想象。"
              className="font-heading text-2xl font-semibold tracking-tight text-fg sm:text-4xl"
            />
            <p className="mt-3 text-[0.9375rem] leading-7 text-pretty text-fg-secondary sm:text-base">
              一些关于设计、交互与 Web 的探索。点进去，亲自逛逛。
            </p>
          </div>

          {animated && (
            <nav aria-label="作品快速定位" className="flex flex-wrap items-center gap-1.5">
              {works.map((work, index) => {
                const isActive = index === activeIndex;
                return (
                  <button
                    key={work.id}
                    type="button"
                    onClick={() => scrollToWork(index)}
                    aria-current={isActive ? 'true' : undefined}
                    aria-label={`定位至 ${work.title}`}
                    className={`font-mono-tabular cursor-pointer rounded-full border px-3 py-1.5 text-xs transition-all ${
                      isActive
                        ? 'border-highlight/25 bg-highlight/12 text-fg'
                        : 'border-transparent bg-transparent text-fg-subtle hover:border-highlight/12 hover:text-fg-secondary'
                    }`}
                  >
                    {toIndexLabel(index + 1)} {work.title}
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        {/* 3D Continuous Overlapping Work Cards */}
        <div className={animated ? 'relative flex w-full flex-1 items-center' : 'relative w-full'}>
          {works.map((work, index) => {
            const isVisualLeft = index % 2 === 0;
            return (
              <article
                key={work.id}
                ref={(el) => {
                  slotRefs.current[index].article = el;
                }}
                onFocus={() => {
                  const slot = slotRefs.current[index];
                  if (animated && !slot.latestTf?.isInteractive) {
                    scrollToWork(index, 'instant');
                  }
                }}
                aria-label={work.title}
                className={animated ? 'absolute inset-0 flex items-center' : 'relative py-8'}
              >
                <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
                  <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-12 lg:gap-8 xl:gap-10">
                    <WorkCardVisual
                      work={work}
                      isVisualLeft={isVisualLeft}
                      onVisualMount={(el) => {
                        slotRefs.current[index].visual = el;
                      }}
                      onTiltTargetChange={(rx, ry) => {
                        const slot = slotRefs.current[index];
                        slot.targetTilt = { rx, ry };
                        wakeTickerRef.current();
                      }}
                    />

                    <div
                      ref={(el) => {
                        slotRefs.current[index].panel = el;
                      }}
                      data-work-part="panel"
                      className={`min-w-0 will-change-transform lg:col-span-6 xl:col-span-5 ${
                        isVisualLeft ? 'lg:order-2' : 'lg:order-1'
                      }`}
                    >
                      <GlassCard className="p-5! sm:p-7!">
                        <div className="font-mono-tabular mb-2.5 flex items-center gap-2 text-xs text-fg-muted">
                          <span>{toIndexLabel(index + 1)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{work.year}</span>
                        </div>

                        <h3 className="mb-2 font-heading text-xl leading-snug font-semibold tracking-tight text-fg sm:text-2xl">
                          {work.title}
                        </h3>
                        <p className="mb-3 text-sm leading-relaxed text-pretty text-brand-text">
                          {work.subtitle}
                        </p>
                        <p className="mb-4 text-[0.9375rem] leading-[1.7] text-pretty text-fg-secondary sm:text-base">
                          {work.description}
                        </p>

                        {work.website && (
                          <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-y border-highlight/10 py-3">
                            <span className="text-xs text-fg-muted">在线体验</span>
                            <span className="font-mono-tabular text-sm font-medium wrap-anywhere text-fg">
                              {work.website}
                            </span>
                          </div>
                        )}

                        <div className="mb-5 text-xs text-fg-on-glass">{work.tags.join(' · ')}</div>

                        <div className="flex flex-wrap items-center gap-3">
                          {work.website && (
                            <SiteMagnet variant="workLink">
                              <a
                                href={work.website}
                                target="_blank"
                                rel="noreferrer"
                                className="work-website-link min-h-11 rounded-full px-4 py-2.5 text-sm font-medium whitespace-nowrap"
                              >
                                <span>访问线上作品</span>
                                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </a>
                            </SiteMagnet>
                          )}
                          <a
                            href={work.href}
                            className="inline-flex min-h-11 items-center rounded-full border border-highlight/12 px-4 py-2.5 text-sm font-medium whitespace-nowrap text-fg-secondary transition-colors hover:border-highlight/28 hover:text-fg"
                          >
                            作品详情
                          </a>
                        </div>
                      </GlassCard>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Quiet ongoing creative status beneath the showcase */}
        <div className="mx-auto flex w-full max-w-6xl shrink-0 flex-col justify-between gap-2 px-5 pt-4 text-xs text-fg-subtle sm:flex-row sm:items-center sm:px-8 md:pt-0">
          <span>下一个想法，正在路上。</span>
          <span className="font-mono-tabular text-xs tracking-wider text-fg-subtle">
            ALWAYS A WORK IN PROGRESS.
          </span>
        </div>
      </div>
    </div>
  );
}

const WINDOW_SPAN = 0.36;

function WorkCardVisual({
  work,
  isVisualLeft,
  onVisualMount,
  onTiltTargetChange,
}: {
  work: WorkSummary;
  isVisualLeft: boolean;
  onVisualMount: (el: HTMLDivElement | null) => void;
  onTiltTargetChange: (rx: number, ry: number) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      ref={onVisualMount}
      data-work-part="visual"
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        const nx = (e.clientX - box.left) / Math.max(box.width, 1) - 0.5;
        const ny = (e.clientY - box.top) / Math.max(box.height, 1) - 0.5;
        onTiltTargetChange(-ny * 3.2, nx * 4.2);
      }}
      onPointerLeave={() => onTiltTargetChange(0, 0)}
      className={`will-change-transform lg:col-span-6 xl:col-span-7 ${
        isVisualLeft ? 'lg:order-1' : 'lg:order-2'
      }`}
    >
      <div className="relative overflow-hidden rounded-surface border border-highlight/15 bg-bg-elevated shadow-[0_28px_72px_-22px_color-mix(in_srgb,var(--site-shadow)_92%,transparent)]">
        {!imgFailed ? (
          <img
            src={work.cover}
            alt={work.coverAlt}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="block aspect-video w-full object-cover"
          />
        ) : (
          <div className="cosmic-fallback-canvas flex aspect-video w-full flex-col items-center justify-center p-8">
            <span className="font-heading text-2xl text-fg">{work.title}</span>
          </div>
        )}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, color-mix(in srgb, var(--site-highlight) 5%, transparent) 0%, transparent 24%, color-mix(in srgb, var(--site-bg) 28%, transparent) 100%)',
          }}
        />
      </div>
    </div>
  );
}

function toIndexLabel(idx: number): string {
  return idx < 10 ? `0${idx}` : `${idx}`;
}
