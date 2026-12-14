import { useEffect, useId, useRef, useState } from 'react';

interface ElectricLogoProps {
  compact?: boolean;
  /** Animation speed multiplier (lower = calmer & more restrained) */
  speed?: number;
  /** Subtle ambient pulse intensity [0..1] */
  pulse?: number;
  /** Enable pointer-reactive electric arc attraction */
  interactive?: boolean;
  /** Strength of cursor electric surge [0..1] */
  cursorIntensity?: number;
  /** Radius in px around cursor that excites electric arcs */
  cursorRadius?: number;
  /** Subtle SVG displacement shimmer intensity on the black-hole accretion arc */
  chaos?: number;
}

/**
 * Integrated Black-Hole `zhou.` Brand Mark with restrained ReactBits ElectricLogo arcs.
 * Replaces any separate side icon by turning the circular letter `o` inside `zhou.`
 * directly into the event horizon + luminous accretion ring.
 */
export default function ElectricLogo({
  compact = false,
  speed = 0.42,
  pulse = 0.3,
  interactive = true,
  cursorIntensity = 0.4,
  cursorRadius = 72,
  chaos = 0.26,
}: ElectricLogoProps) {
  const filterId = useId().replace(/:/g, '');
  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const holeRef = useRef<SVGSVGElement | null>(null);
  const dotRef = useRef<HTMLSpanElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number; inside: boolean; burst: number }>({
    x: 0,
    y: 0,
    inside: false,
    burst: 0,
  });
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper || compact) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || speed <= 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Canvas cannot resolve CSS variables directly. Refresh the semantic palette
    // with its geometry rather than maintaining a separate JavaScript palette.
    const colors = { fg: '', brand: '', accent: '', highlight: '' };
    const withAlpha = (color: string, alpha: number) => {
      const channels = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
      return `rgba(${channels.join(', ')}, ${alpha})`;
    };

    let rafId = 0;
    let width = 148;
    let height = 56;
    let holeCx = 68;
    let holeCy = 26;
    let holeRx = 14;
    let holeRy = 5.5;
    let ringR = 9;
    let dotCx = width - 10;
    let dotCy = height - 12;
    let baselineY = height - 8;

    const syncMetrics = () => {
      const theme = getComputedStyle(wrapper);
      for (const name of ['fg', 'brand', 'accent', 'highlight'] as const) {
        colors[name] = theme.getPropertyValue(`--site-${name}`).trim();
      }
      const wrapRect = wrapper.getBoundingClientRect();
      const canvasRect = canvas.getBoundingClientRect();
      width = Math.max(Math.round(canvasRect.width || wrapRect.width), 120);
      height = Math.max(Math.round(canvasRect.height || wrapRect.height), 48);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const holeEl = holeRef.current;
      if (holeEl) {
        const holeRect = holeEl.getBoundingClientRect();
        holeCx = holeRect.left - canvasRect.left + holeRect.width * 0.5;
        holeCy = holeRect.top - canvasRect.top + holeRect.height * 0.5;
        holeRx = holeRect.width * 0.45;
        holeRy = holeRect.height * 0.16;
        ringR = holeRect.width * 0.255;
      } else {
        holeCx = width * 0.56;
        holeCy = height * 0.54;
        ringR = 8.5;
      }

      const dotEl = dotRef.current;
      if (dotEl) {
        const dotRect = dotEl.getBoundingClientRect();
        dotCx = dotRect.left - canvasRect.left + dotRect.width * 0.5;
        dotCy = dotRect.top - canvasRect.top + dotRect.height * 0.5;
        baselineY = dotRect.bottom - canvasRect.top + 3.5;
      } else {
        dotCx = width - 12;
        dotCy = holeCy + holeRx * 0.35;
        baselineY = height - 8;
      }
    };

    syncMetrics();
    const ro = new ResizeObserver(syncMetrics);
    ro.observe(wrapper);

    const drawElectricArc = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      amp: number,
      alpha: number,
      seed: number,
      color: string,
      lineWidth = 1.2,
      withCore = false,
      segments = 9,
    ) => {
      const pts: Array<[number, number]> = [[x1, y1]];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(Math.hypot(dx, dy), 1);
      const nx = -dy / len;
      const ny = dx / len;

      for (let i = 1; i < segments; i++) {
        const t = i / segments;
        const env = Math.sin(t * Math.PI);
        const jitter =
          (Math.sin(seed * 23.7 + i * 9.3) * 0.6 + Math.cos(seed * 37.9 + i * 13.7) * 0.4) *
          amp *
          env;
        pts.push([x1 + dx * t + nx * jitter, y1 + dy * t + ny * jitter]);
      }
      pts.push([x2, y2]);

      const trace = () => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i][0], pts[i][1]);
        }
      };

      ctx.save();
      trace();
      ctx.shadowColor = color;
      ctx.shadowBlur = withCore ? 9 : 6;
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      if (withCore) {
        trace();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = colors.highlight;
        ctx.globalAlpha = Math.min(0.95, alpha * 0.92);
        ctx.lineWidth = Math.max(0.55, lineWidth * 0.45);
        ctx.stroke();
      }
      ctx.restore();

      return pts;
    };

    const evalQuadBezier = (
      p0x: number,
      p0y: number,
      cx: number,
      cy: number,
      p1x: number,
      p1y: number,
      t: number,
    ): [number, number] => {
      const u = 1 - t;
      return [
        u * u * p0x + 2 * u * t * cx + t * t * p1x,
        u * u * p0y + 2 * u * t * cy + t * t * p1y,
      ];
    };

    let lastTick = performance.now();
    let phase = 0;
    let disposed = false;

    const tick = (now: number) => {
      if (disposed || document.hidden) {
        rafId = 0;
        return;
      }
      const dt = Math.min((now - lastTick) / 1000, 0.05);
      lastTick = now;
      phase += dt * speed * 2.4;

      pointerRef.current.burst = Math.max(0, pointerRef.current.burst - dt * 1.7);
      ctx.clearRect(0, 0, width, height);

      const p = pointerRef.current;
      const distToHole = p.inside ? Math.hypot(p.x - holeCx, p.y - holeCy) : 999;
      const proximity =
        interactive && p.inside
          ? Math.max(0, 1 - distToHole / Math.max(cursorRadius, 24)) * cursorIntensity
          : 0;

      const energy = Math.min(1.2, pulse * 0.75 + proximity * 1.15 + p.burst * 0.9);

      // 1. Strengthened orbiting electric plasma arcs around the `o` black-hole accretion disk
      const diskArcCount = proximity > 0.08 || p.burst > 0.08 ? 4 : 3;
      const rot = -0.35;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);

      for (let i = 0; i < diskArcCount; i++) {
        const a0 = phase * (1.28 + i * 0.44) + i * 1.65;
        const span = 0.95 + 0.25 * Math.sin(phase * 1.9 + i);
        const a1 = a0 + span;

        const lx0 = Math.cos(a0) * holeRx;
        const ly0 = Math.sin(a0) * holeRy;
        const lx1 = Math.cos(a1) * holeRx;
        const ly1 = Math.sin(a1) * holeRy;

        const x1 = holeCx + lx0 * cosR - ly0 * sinR;
        const y1 = holeCy + lx0 * sinR + ly0 * cosR;
        const x2 = holeCx + lx1 * cosR - ly1 * sinR;
        const y2 = holeCy + lx1 * sinR + ly1 * cosR;

        const shimmerAlpha =
          (0.44 + 0.3 * (0.5 + 0.5 * Math.sin(phase * 3.1 + i * 1.7))) * (0.75 + energy * 0.65);

        const pts = drawElectricArc(
          x1,
          y1,
          x2,
          y2,
          1.7 + chaos * 2.5 + p.burst * 2.4 + proximity * 1.4,
          Math.min(0.95, shimmerAlpha),
          Math.floor(phase * 11.5) + i * 19,
          i % 2 === 0 ? colors.brand : colors.accent,
          1.35 + energy * 0.35,
          true,
          9,
        );

        // Occasional micro fork branching outward from the electric arc
        if ((i + Math.floor(phase * 5.2)) % 3 === 0 && pts.length > 4) {
          const mid = pts[Math.floor(pts.length * 0.5)];
          const outAngle =
            Math.atan2(mid[1] - holeCy, mid[0] - holeCx) + (i % 2 === 0 ? 0.35 : -0.35);
          const forkLen = 4.2 + energy * 4.5;
          drawElectricArc(
            mid[0],
            mid[1],
            mid[0] + Math.cos(outAngle) * forkLen,
            mid[1] + Math.sin(outAngle) * forkLen,
            1.1 + chaos * 1.4,
            Math.min(0.78, shimmerAlpha * 0.72),
            Math.floor(phase * 15) + i * 31,
            colors.fg,
            0.85,
            false,
            5,
          );
        }
      }

      // 2. Photon-ring surface electric corona arcs hugging the circular `o` horizon
      const coronaCount = proximity > 0.1 || p.burst > 0.1 ? 3 : 2;
      for (let i = 0; i < coronaCount; i++) {
        const theta0 = -phase * (1.55 + i * 0.38) + i * Math.PI;
        const theta1 = theta0 + 0.78;
        const rPulse = ringR * (1.03 + 0.04 * Math.sin(phase * 4.2 + i));
        const cx1 = holeCx + Math.cos(theta0) * rPulse;
        const cy1 = holeCy + Math.sin(theta0) * rPulse;
        const cx2 = holeCx + Math.cos(theta1) * rPulse;
        const cy2 = holeCy + Math.sin(theta1) * rPulse;

        const coronaAlpha =
          (0.36 + 0.28 * (0.5 + 0.5 * Math.cos(phase * 3.8 + i * 2.1))) * (0.72 + energy * 0.7);

        drawElectricArc(
          cx1,
          cy1,
          cx2,
          cy2,
          1.35 + chaos * 1.8 + p.burst * 1.9,
          Math.min(0.92, coronaAlpha),
          Math.floor(phase * 13.0) + i * 29 + 7,
          colors.fg,
          1.1,
          true,
          7,
        );
      }

      // 3. Gravitational capture tidal stream peeling off the `.` planet under `u` into black hole `o`
      const streamStartX = dotCx - 3.2;
      const streamStartY = dotCy - 0.8;
      const streamEndX = holeCx + ringR * 0.78;
      const streamEndY = holeCy + ringR * 0.62;
      const ctrlX = (streamStartX + streamEndX) * 0.52;
      const ctrlY = Math.max(dotCy, baselineY) + 3.8;

      ctx.save();
      const streamGrad = ctx.createLinearGradient(
        streamStartX,
        streamStartY,
        streamEndX,
        streamEndY,
      );
      streamGrad.addColorStop(0, withAlpha(colors.fg, 0.78));
      streamGrad.addColorStop(0.45, withAlpha(colors.brand, 0.52));
      streamGrad.addColorStop(1, withAlpha(colors.accent, 0.16));

      ctx.beginPath();
      ctx.moveTo(streamStartX, streamStartY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, streamEndX, streamEndY);
      ctx.strokeStyle = streamGrad;
      ctx.shadowColor = colors.brand;
      ctx.shadowBlur = 5;
      ctx.lineWidth = 1.15 + energy * 0.35;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Secondary inner tidal filament slightly higher on the pull arc
      ctx.beginPath();
      ctx.moveTo(streamStartX, streamStartY - 1.2);
      ctx.quadraticCurveTo(ctrlX - 2, ctrlY - 2.4, streamEndX + 1.5, streamEndY - 1.5);
      ctx.strokeStyle = withAlpha(colors.accent, 0.34);
      ctx.shadowBlur = 3;
      ctx.lineWidth = 0.75;
      ctx.stroke();
      ctx.restore();

      // Stripped planetary matter particles accelerating from planet `.` into black hole `o`
      const particleCount = 4;
      for (let i = 0; i < particleCount; i++) {
        const rawT = (phase * 0.52 + i / particleCount) % 1;
        // Accelerate smoothly as matter approaches the black hole event horizon
        const easedT = rawT * rawT * 0.55 + rawT * 0.45;
        const [px, py] = evalQuadBezier(
          streamStartX,
          streamStartY,
          ctrlX,
          ctrlY,
          streamEndX,
          streamEndY,
          easedT,
        );
        const fade = Math.sin(rawT * Math.PI);
        const size = (1.15 + (1 - easedT) * 0.75) * (0.85 + energy * 0.3);
        ctx.save();
        ctx.fillStyle = i % 2 === 0 ? colors.highlight : colors.brand;
        ctx.shadowColor = colors.brand;
        ctx.shadowBlur = 5;
        ctx.globalAlpha = Math.min(0.95, fade * (0.72 + energy * 0.35));
        ctx.beginPath();
        ctx.arc(px, py, size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4. Subtle plasma baseline filament & occasional electric arc snap from planet `.` to `o`
      drawElectricArc(
        8,
        baselineY,
        Math.max(width - 18, dotCx - 6),
        baselineY,
        0.55 + chaos * 0.75 + proximity * 0.85,
        Math.min(0.28, 0.09 + energy * 0.16),
        Math.floor(phase * 6.0) + 41,
        colors.brand,
        0.85,
      );

      // Electric discharge bridge: cursor attraction or pulsing capture spark from planet -> black hole
      if ((interactive && p.inside && proximity > 0.08) || p.burst > 0.08) {
        const targetX = p.inside ? Math.min(width - 4, Math.max(4, p.x)) : dotCx;
        const targetY = p.inside ? Math.min(height - 4, Math.max(4, p.y)) : dotCy;
        const bridgeAngle = Math.atan2(targetY - holeCy, targetX - holeCx);
        const startX = holeCx + Math.cos(bridgeAngle) * ringR;
        const startY = holeCy + Math.sin(bridgeAngle) * ringR;
        drawElectricArc(
          startX,
          startY,
          targetX,
          targetY,
          1.9 + p.burst * 2.5,
          Math.min(0.75, 0.28 + proximity * 0.52 + p.burst * 0.45),
          Math.floor(phase * 14),
          colors.fg,
          1.15,
          true,
          9,
        );
      } else if (Math.sin(phase * 2.7) > 0.42) {
        // Periodic delicate tidal electric snap between the captured planet's left limb and `o`
        const snapPulse = (Math.sin(phase * 2.7) - 0.42) / 0.58;
        const [midX, midY] = evalQuadBezier(
          streamStartX,
          streamStartY,
          ctrlX,
          ctrlY,
          streamEndX,
          streamEndY,
          0.5,
        );
        drawElectricArc(
          streamStartX,
          streamStartY,
          midX,
          midY,
          1.3 + chaos * 1.2,
          0.35 * snapPulse,
          Math.floor(phase * 18) + 9,
          colors.brand,
          0.95,
          true,
          6,
        );
      }

      // 5. Soft asymmetric Roche-lobe glow pulled slightly leftward toward the black hole
      const dotPulseAlpha = 0.3 + 0.18 * Math.sin(phase * 2.1) + p.burst * 0.35;
      const glowX = dotCx - 1.5;
      const grad = ctx.createRadialGradient(glowX, dotCy, 0.5, glowX, dotCy, 8.5 + p.burst * 4);
      grad.addColorStop(0, withAlpha(colors.fg, Math.min(0.78, dotPulseAlpha)));
      grad.addColorStop(0.55, withAlpha(colors.brand, dotPulseAlpha * 0.45));
      grad.addColorStop(1, withAlpha(colors.brand, 0));
      ctx.globalAlpha = 1;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(glowX, dotCy, 9.5 + p.burst * 4, 0, Math.PI * 2);
      ctx.fill();

      rafId = requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!disposed && !rafId) {
        lastTick = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    if (!document.hidden) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      ro.disconnect();
    };
  }, [compact, speed, pulse, interactive, cursorIntensity, cursorRadius, chaos]);

  const handlePointerMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!interactive || compact) return;
    const rect = e.currentTarget.getBoundingClientRect();
    pointerRef.current.x = e.clientX - rect.left;
    pointerRef.current.y = e.clientY - rect.top;
    pointerRef.current.inside = true;
  };

  const handlePointerLeave = () => {
    pointerRef.current.inside = false;
    setHovered(false);
  };

  const handleClick = () => {
    if (compact) return;
    pointerRef.current.burst = 1;
  };

  return (
    <span
      ref={wrapperRef}
      onPointerMove={handlePointerMove}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={handlePointerLeave}
      onClick={handleClick}
      className={`group relative inline-flex items-baseline font-heading leading-none font-semibold tracking-[-0.03em] text-fg select-none ${
        compact ? 'py-0.5 text-[1.28rem]' : 'px-1.5 py-2 text-[1.82rem] sm:text-[2.15rem]'
      }`}
      style={{
        textShadow: hovered
          ? '0 0 24px color-mix(in srgb, var(--site-brand) 56%, transparent)'
          : '0 0 14px color-mix(in srgb, var(--site-brand) 24%, transparent)',
      }}
    >
      {/* SVG turbulence filter for live electromagnetic accretion ring shimmer */}
      {!compact && (
        <svg className="absolute h-0 w-0 overflow-hidden" aria-hidden="true">
          <defs>
            <filter id={`electric-${filterId}`} x="-40%" y="-40%" width="180%" height="180%">
              <feTurbulence
                type="turbulence"
                baseFrequency="0.042"
                numOctaves="2"
                result="noise"
                seed="5"
              >
                <animate
                  attributeName="baseFrequency"
                  dur="3.6s"
                  values="0.034;0.055;0.034"
                  repeatCount="indefinite"
                />
              </feTurbulence>
              <feDisplacementMap
                in="SourceGraphic"
                in2="noise"
                scale={hovered ? 2.4 : 1.35}
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
        </svg>
      )}

      {/* Electric plasma arcs around `o` + gravitational tidal capture stream from planet `.` */}
      {!compact && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-1 -inset-y-1 z-20 h-[calc(100%+0.5rem)] w-[calc(100%+0.5rem)]"
        />
      )}

      <span className="cosmic-shiny-text relative z-10">zh</span>

      {/* Integrated Black-Hole `o` glyph locked to Outfit lowercase x-height & optical centerline */}
      <span
        className="relative z-10 mx-[0.04em] inline-block align-baseline"
        style={{
          width: '0.62em',
          height: '0.50em',
          marginBottom: '-0.012em',
        }}
      >
        <span className="pointer-events-none absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.06]">
          <svg
            ref={holeRef}
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
            className="h-[1.02em] w-[1.02em] shrink-0 overflow-visible"
          >
            <defs>
              <radialGradient id={`bh-halo-${filterId}`} cx="50%" cy="50%" r="50%">
                <stop offset="36%" stopColor="var(--site-bg)" stopOpacity="1" />
                <stop offset="68%" stopColor="var(--site-brand)" stopOpacity="0.48" />
                <stop offset="100%" stopColor="var(--site-accent)" stopOpacity="0" />
              </radialGradient>
              <linearGradient
                id={`bh-ring-${filterId}`}
                x1="6"
                y1="6"
                x2="26"
                y2="26"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="var(--site-highlight)" />
                <stop offset="52%" stopColor="var(--site-fg)" />
                <stop offset="100%" stopColor="var(--site-brand)" />
              </linearGradient>
              <linearGradient
                id={`bh-disk-${filterId}`}
                x1="1"
                y1="10"
                x2="31"
                y2="22"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="var(--site-accent)" stopOpacity="0.28" />
                <stop offset="45%" stopColor="var(--site-highlight)" stopOpacity="0.98" />
                <stop offset="100%" stopColor="var(--site-brand)" stopOpacity="0.38" />
              </linearGradient>
            </defs>

            {/* Soft gravitational glow behind `o` */}
            <circle cx="16" cy="16" r="13.2" fill={`url(#bh-halo-${filterId})`} />

            {/* Back arc of tilted accretion ellipse */}
            <path
              d="M 2.8 20.6 A 14.2 4.3 -20 0 1 29.2 11.4"
              stroke={`url(#bh-disk-${filterId})`}
              strokeOpacity="0.48"
              strokeWidth="1.3"
              strokeLinecap="round"
              filter={!compact ? `url(#electric-${filterId})` : undefined}
            />

            {/* Event horizon void core */}
            <circle cx="16" cy="16" r="5.6" fill="var(--site-bg)" />

            {/* Crisp luminous photon ring forming the legible lowercase `o` */}
            <circle
              cx="16"
              cy="16"
              r="7.45"
              stroke={`url(#bh-ring-${filterId})`}
              strokeWidth="2.85"
            />

            {/* Front bright accretion sweep cutting cleanly across the photon horizon */}
            <path
              d="M 29.2 11.4 A 14.2 4.3 -20 0 1 2.8 20.6"
              stroke={`url(#bh-disk-${filterId})`}
              strokeWidth="1.7"
              strokeLinecap="round"
              filter={!compact ? `url(#electric-${filterId})` : undefined}
            />
          </svg>
        </span>
        <span className="sr-only">o</span>
      </span>

      <span className="cosmic-shiny-text relative z-10">u</span>

      {/* Trailing `.` designed as a ringed planet being gravitationally pulled toward the black hole */}
      <span
        ref={dotRef}
        aria-hidden="true"
        className="relative z-10 ml-[0.09em] inline-block align-baseline"
        style={{
          width: '0.23em',
          height: '0.23em',
          marginBottom: '-0.008em',
        }}
      >
        <span className="pointer-events-none absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-[-56%] group-hover:scale-110">
          <svg
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="h-[0.39em] w-[0.39em] shrink-0 overflow-visible"
          >
            <defs>
              {/* Crescent illumination from the black-hole accretion glow on the left */}
              <radialGradient id={`planet-body-${filterId}`} cx="26%" cy="44%" r="78%">
                <stop offset="0%" stopColor="var(--site-highlight)" />
                <stop offset="38%" stopColor="var(--site-brand)" />
                <stop
                  offset="72%"
                  stopColor="color-mix(in srgb, var(--site-brand) 65%, var(--site-bg))"
                />
                <stop
                  offset="100%"
                  stopColor="color-mix(in srgb, var(--site-brand) 12%, var(--site-bg))"
                />
              </radialGradient>
              <linearGradient
                id={`planet-ring-${filterId}`}
                x1="2"
                y1="19"
                x2="26"
                y2="9"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="var(--site-highlight)" stopOpacity="0.95" />
                <stop offset="50%" stopColor="var(--site-brand)" stopOpacity="0.65" />
                <stop offset="100%" stopColor="var(--site-accent)" stopOpacity="0.22" />
              </linearGradient>
              <linearGradient
                id={`planet-wisp-${filterId}`}
                x1="0"
                y1="14"
                x2="11"
                y2="14"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="var(--site-accent)" stopOpacity="0" />
                <stop offset="100%" stopColor="var(--site-fg)" stopOpacity="0.88" />
              </linearGradient>
            </defs>

            {/* Subtle leftward Roche-lobe tidal tail being pulled off the planet */}
            <path
              d="M 9.2 13.8 Q 4.8 14.4 0.8 16.4"
              stroke={`url(#planet-wisp-${filterId})`}
              strokeWidth="1.25"
              strokeLinecap="round"
            />

            {/* Back half of tilted planetary ring */}
            {/* <path
              d="M 4.4 17.8 A 10.6 3.1 -22 0 1 24.4 10.2"
              stroke={`url(#planet-ring-${filterId})`}
              strokeOpacity="0.46"
              strokeWidth="1.1"
              strokeLinecap="round"
            /> */}

            {/* Planet sphere with black-hole-facing lit limb */}
            <circle cx="14.4" cy="14" r="6.7" fill={`url(#planet-body-${filterId})`} />

            {/* Crisp lit inner-facing crescent highlight facing `o` */}
            {/* <path
              d="M 11.4 8.0 A 6.7 6.7 0 0 0 10.6 19.6"
              stroke="var(--site-highlight)"
              strokeOpacity="0.85"
              strokeWidth="0.95"
              strokeLinecap="round"
            /> */}

            {/* Front tilted ring fragment sweeping across the planet */}
            {/* <path
              d="M 24.4 10.2 A 10.6 3.1 -22 0 1 4.4 17.8"
              stroke={`url(#planet-ring-${filterId})`}
              strokeWidth="1.35"
              strokeLinecap="round"
            /> */}
          </svg>
        </span>
      </span>
      <span className="sr-only">.</span>
    </span>
  );
}
