import { useEffect, useRef } from 'react';

interface TargetCursorProps {
  targetSelector?: string;
  spinDuration?: number;
  hoverDuration?: number;
  cornerSize?: number;
  parallaxOn?: boolean;
  hideDefaultCursor?: boolean;
}

/**
 * ReactBits TargetCursor implementation:
 * Precision crosshair cursor whose 4 corner brackets spin smoothly in idle void
 * and magnetically snap around interactive links, buttons, tabs, and cards.
 */
export default function TargetCursor({
  targetSelector = 'a, button, summary, [role="tab"], [role="button"], input[type="range"], .cursor-target',
  spinDuration = 5.2,
  hoverDuration = 0.22,
  cornerSize = 10,
  parallaxOn = true,
  hideDefaultCursor = true,
}: TargetCursorProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const spinnerRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLSpanElement | null>(null);
  const cornersRef = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isFinePointer = window.matchMedia('(pointer: fine)').matches;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!isFinePointer || prefersReduced) return;

    const root = rootRef.current;
    const spinner = spinnerRef.current;
    if (!root || !spinner) return;

    if (hideDefaultCursor) {
      document.body.classList.add('target-cursor-active');
    }

    let visible = false;
    let mouseX = window.innerWidth * 0.5;
    let mouseY = window.innerHeight * 0.5;
    let smoothX = mouseX;
    let smoothY = mouseY;

    let activeTarget: Element | null = null;
    let spinAngle = 0;
    let pressScale = 1;
    let targetPressScale = 1;

    // Order: [TL, TR, BR, BL]
    const idleSpread = 13;
    const curCorners = [
      { x: -idleSpread, y: -idleSpread },
      { x: idleSpread, y: -idleSpread },
      { x: idleSpread, y: idleSpread },
      { x: -idleSpread, y: idleSpread },
    ];

    let rafId = 0;
    let lastTime = performance.now();

    const showCursor = () => {
      if (!visible) {
        visible = true;
        root.style.opacity = '1';
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      mouseX = e.clientX;
      mouseY = e.clientY;
      showCursor();

      const under = document.elementFromPoint(e.clientX, e.clientY);
      const matched = under ? under.closest(targetSelector) : null;
      activeTarget = matched;
    };

    const onPointerDown = () => {
      targetPressScale = 0.82;
    };

    const onPointerUp = () => {
      targetPressScale = 1;
    };

    const onMouseLeaveWindow = () => {
      visible = false;
      activeTarget = null;
      root.style.opacity = '0';
    };

    let disposed = false;

    const tick = (now: number) => {
      if (disposed || document.hidden) {
        rafId = 0;
        return;
      }
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.05);
      lastTime = now;

      const posFactor = 1 - Math.exp(-28 * dt);
      smoothX += (mouseX - smoothX) * posFactor;
      smoothY += (mouseY - smoothY) * posFactor;

      pressScale += (targetPressScale - pressScale) * (1 - Math.exp(-24 * dt));

      root.style.transform = `translate3d(${smoothX.toFixed(2)}px, ${smoothY.toFixed(2)}px, 0)`;

      if (activeTarget && !document.contains(activeTarget)) {
        activeTarget = null;
      }

      const snapLambda = 1 / Math.max(hoverDuration * 0.25, 0.032);
      const cornerFactor = 1 - Math.exp(-snapLambda * dt);

      if (activeTarget) {
        // Shortest angular distance back to 0deg so lock-on brackets align square with target
        let norm = ((spinAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        if (norm > Math.PI) norm -= Math.PI * 2;
        spinAngle = norm * (1 - cornerFactor);
        spinner.style.transform = `rotate(${((spinAngle * 180) / Math.PI).toFixed(2)}deg)`;

        const rect = activeTarget.getBoundingClientRect();
        const pad = 7;
        const left = rect.left - pad;
        const right = rect.right + pad;
        const top = rect.top - pad;
        const bottom = rect.bottom + pad;

        let px = 0;
        let py = 0;
        if (parallaxOn) {
          const cx = rect.left + rect.width * 0.5;
          const cy = rect.top + rect.height * 0.5;
          px = ((mouseX - cx) / Math.max(rect.width * 0.5, 1)) * 2.5;
          py = ((mouseY - cy) / Math.max(rect.height * 0.5, 1)) * 2.5;
        }

        const worldTargets = [
          { x: left - smoothX + px, y: top - smoothY + py },
          { x: right - smoothX + px, y: top - smoothY + py },
          { x: right - smoothX + px, y: bottom - smoothY + py },
          { x: left - smoothX + px, y: bottom - smoothY + py },
        ];

        const cosA = Math.cos(-spinAngle);
        const sinA = Math.sin(-spinAngle);

        for (let i = 0; i < 4; i++) {
          const tx = worldTargets[i].x * cosA - worldTargets[i].y * sinA;
          const ty = worldTargets[i].x * sinA + worldTargets[i].y * cosA;
          curCorners[i].x += (tx - curCorners[i].x) * cornerFactor;
          curCorners[i].y += (ty - curCorners[i].y) * cornerFactor;
          const cornerEl = cornersRef.current[i];
          if (cornerEl) {
            cornerEl.style.transform = `translate3d(${curCorners[i].x.toFixed(2)}px, ${curCorners[i].y.toFixed(2)}px, 0) scale(${pressScale.toFixed(3)})`;
            cornerEl.style.borderColor = 'color-mix(in srgb, var(--site-fg) 94%, transparent)';
          }
        }
        if (dotRef.current) {
          dotRef.current.style.transform = `translate3d(-50%, -50%, 0) scale(${(0.75 * pressScale).toFixed(3)})`;
          dotRef.current.style.opacity = '0.68';
        }
      } else {
        spinAngle = (spinAngle + (Math.PI * 2 * dt) / Math.max(spinDuration, 1)) % (Math.PI * 2);
        spinner.style.transform = `rotate(${((spinAngle * 180) / Math.PI).toFixed(2)}deg)`;

        const r = idleSpread * pressScale;
        const idleTargets = [
          { x: -r, y: -r },
          { x: r, y: -r },
          { x: r, y: r },
          { x: -r, y: r },
        ];

        for (let i = 0; i < 4; i++) {
          curCorners[i].x += (idleTargets[i].x - curCorners[i].x) * cornerFactor;
          curCorners[i].y += (idleTargets[i].y - curCorners[i].y) * cornerFactor;
          const cornerEl = cornersRef.current[i];
          if (cornerEl) {
            cornerEl.style.transform = `translate3d(${curCorners[i].x.toFixed(2)}px, ${curCorners[i].y.toFixed(2)}px, 0) scale(${pressScale.toFixed(3)})`;
            cornerEl.style.borderColor = 'color-mix(in srgb, var(--site-brand) 78%, transparent)';
          }
        }

        if (dotRef.current) {
          dotRef.current.style.transform = `translate3d(-50%, -50%, 0) scale(${pressScale.toFixed(3)})`;
          dotRef.current.style.opacity = '1';
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!disposed && !rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const syncBodyCursorClass = () => {
      if (hideDefaultCursor) {
        document.body.classList.add('target-cursor-active');
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    document.addEventListener('mouseleave', onMouseLeaveWindow);
    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('astro:page-load', syncBodyCursorClass);
    if (!document.hidden) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('mouseleave', onMouseLeaveWindow);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.removeEventListener('astro:page-load', syncBodyCursorClass);
      document.body.classList.remove('target-cursor-active');
    };
  }, [targetSelector, spinDuration, hoverDuration, parallaxOn, hideDefaultCursor]);

  const cornerOffset = `${cornerSize}px`;

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      data-testid="target-cursor"
      className="pointer-events-none fixed top-0 left-0 z-9999 hidden opacity-0 transition-opacity duration-200 will-change-transform md:block"
    >
      {/* Center reticle dot */}
      <span
        ref={dotRef}
        className="absolute top-0 left-0 h-1 w-1 rounded-full bg-fg shadow-[0_0_8px_color-mix(in_srgb,_var(--site-brand)_95%,_transparent)]"
      />

      {/* Unified rotating reticle frame centered on (0,0) */}
      <div ref={spinnerRef} className="absolute top-0 left-0 h-0 w-0">
        {/* Top-left bracket */}
        <span
          ref={(el) => {
            cornersRef.current[0] = el;
          }}
          style={{ width: cornerOffset, height: cornerOffset, marginLeft: 0, marginTop: 0 }}
          className="absolute top-0 left-0 rounded-tl-xs border-t-[1.5px] border-l-[1.5px] border-brand/80 transition-colors duration-150"
        />
        {/* Top-right bracket */}
        <span
          ref={(el) => {
            cornersRef.current[1] = el;
          }}
          style={{
            width: cornerOffset,
            height: cornerOffset,
            marginLeft: `-${cornerSize}px`,
            marginTop: 0,
          }}
          className="absolute top-0 left-0 rounded-tr-xs border-t-[1.5px] border-r-[1.5px] border-brand/80 transition-colors duration-150"
        />
        {/* Bottom-right bracket */}
        <span
          ref={(el) => {
            cornersRef.current[2] = el;
          }}
          style={{
            width: cornerOffset,
            height: cornerOffset,
            marginLeft: `-${cornerSize}px`,
            marginTop: `-${cornerSize}px`,
          }}
          className="absolute top-0 left-0 rounded-br-xs border-r-[1.5px] border-b-[1.5px] border-brand/80 transition-colors duration-150"
        />
        {/* Bottom-left bracket */}
        <span
          ref={(el) => {
            cornersRef.current[3] = el;
          }}
          style={{
            width: cornerOffset,
            height: cornerOffset,
            marginLeft: 0,
            marginTop: `-${cornerSize}px`,
          }}
          className="absolute top-0 left-0 rounded-bl-xs border-b-[1.5px] border-l-[1.5px] border-brand/80 transition-colors duration-150"
        />
      </div>
    </div>
  );
}
