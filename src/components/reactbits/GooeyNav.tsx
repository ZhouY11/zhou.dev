import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

export interface GooeyNavItem {
  id: string;
  label: string;
}

interface GooeyNavProps {
  items: GooeyNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  ariaLabel: string;
  role?: 'tablist' | 'group';
  animationTime?: number;
  particleCount?: number;
  particleDistances?: [number, number];
  particleR?: number;
  timeVariance?: number;
}

interface GooeyParticle {
  key: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  scale: number;
  rotate: number;
  time: number;
  color: string;
}

const PALETTE = [
  'var(--site-fg)',
  'var(--site-brand)',
  'var(--site-accent)',
  'var(--site-highlight)',
];

function noise(n = 1) {
  return n / 2 - Math.random() * n;
}

function getXY(distance: number, pointIndex: number, totalPoints: number): [number, number] {
  const angle = ((360 + noise(8)) / totalPoints) * pointIndex * (Math.PI / 180);
  return [distance * Math.cos(angle), distance * Math.sin(angle)];
}

/**
 * ReactBits GooeyNav component:
 * Preserves the full ReactBits GooeyNav liquid pill-pop + spiral droplet splash,
 * using an expanded-region alpha SVG filter so droplets fuse organically without
 * distorting buttons or leaving black-box artifacts over the WebGL starfield.
 */
export default function GooeyNav({
  items,
  activeId,
  onSelect,
  ariaLabel,
  role = 'tablist',
  animationTime = 380,
  particleCount = 15,
  particleDistances = [46, 8],
  particleR = 90,
  timeVariance = 140,
}: GooeyNavProps) {
  const filterId = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const [effectBox, setEffectBox] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    ready: boolean;
  }>({ left: 0, top: 0, width: 0, height: 0, ready: false });

  const [particles, setParticles] = useState<GooeyParticle[]>([]);
  const [burstCycle, setBurstCycle] = useState(0);
  const clearTimerRef = useRef<number | null>(null);

  const updateEffectPosition = useCallback(() => {
    const container = containerRef.current;
    const btn = buttonRefs.current[activeId];
    if (!container || !btn) return;
    setEffectBox({
      left: btn.offsetLeft,
      top: btn.offsetTop,
      width: btn.offsetWidth,
      height: btn.offsetHeight,
      ready: true,
    });
  }, [activeId]);

  useLayoutEffect(() => {
    updateEffectPosition();
  }, [updateEffectPosition, items]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver(updateEffectPosition);
    ro.observe(container);
    window.addEventListener('resize', updateEffectPosition);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateEffectPosition);
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current);
      }
    };
  }, [updateEffectPosition]);

  const triggerParticles = () => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const cycle = burstCycle + 1;
    setBurstCycle(cycle);

    const d = particleDistances;
    const r = particleR;
    const maxTime = animationTime * 2 + timeVariance;

    const created: GooeyParticle[] = Array.from({ length: particleCount }, (_, i) => {
      const t = Math.round(animationTime * 1.65 + noise(timeVariance * 1.6));
      const rotate = noise(r / 10);
      const [startX, startY] = getXY(d[0], particleCount - i, particleCount);
      const [endX, endY] = getXY(d[1] + noise(7), particleCount - i, particleCount);
      return {
        key: cycle * 100 + i,
        startX,
        startY,
        endX,
        endY,
        scale: 0.85 + noise(0.22),
        rotate: rotate > 0 ? (rotate + r / 20) * 10 : (rotate - r / 20) * 10,
        time: Math.max(460, t),
        color: PALETTE[i % PALETTE.length],
      };
    });

    setParticles(created);

    if (clearTimerRef.current !== null) {
      window.clearTimeout(clearTimerRef.current);
    }
    clearTimerRef.current = window.setTimeout(() => {
      setParticles([]);
    }, maxTime + 120);
  };

  const handleSelect = (id: string) => {
    if (id !== activeId) {
      triggerParticles();
    }
    onSelect(id);
  };

  return (
    <div
      ref={containerRef}
      role={role}
      aria-label={ariaLabel}
      className="relative inline-flex shrink-0 flex-wrap items-center gap-1 overflow-visible rounded-full border border-highlight/10 bg-highlight/3 p-1 lg:flex-nowrap"
    >
      {/* Compact filter region keeps GPU offscreen allocation lightweight & instantaneous */}
      <svg className="pointer-events-none absolute h-0 w-0 overflow-hidden" aria-hidden="true">
        <defs>
          <filter
            id={`gooey-nav-${filterId}`}
            x="-90%"
            y="-180%"
            width="280%"
            height="460%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur in="SourceGraphic" stdDeviation="5.5" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 19 -9"
              result="goo"
            />
          </filter>
        </defs>
      </svg>

      {/* Gooey Effect Layer anchored cleanly over active tab geometry */}
      {effectBox.ready && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute z-1 grid place-items-center overflow-visible"
          style={{
            left: `${effectBox.left}px`,
            top: `${effectBox.top}px`,
            width: `${effectBox.width}px`,
            height: `${effectBox.height}px`,
            filter: `url(#gooey-nav-${filterId})`,
          }}
        >
          {/* Active pill with elastic liquid pop on tab change (never warps button text) */}
          <span
            key={burstCycle}
            className={`absolute inset-0 rounded-full bg-fg ${
              burstCycle > 0 ? 'gooey-pill-active' : ''
            }`}
          />

          {/* Orbiting liquid droplets fusing with the pill edge */}
          {particles.map((p) => (
            <span
              key={p.key}
              className="gooey-nav-particle pointer-events-none absolute top-1/2 left-1/2"
              style={
                {
                  '--start-x': `${p.startX.toFixed(1)}px`,
                  '--start-y': `${p.startY.toFixed(1)}px`,
                  '--end-x': `${p.endX.toFixed(1)}px`,
                  '--end-y': `${p.endY.toFixed(1)}px`,
                  '--rotate': `${p.rotate.toFixed(1)}deg`,
                  '--scale': p.scale.toFixed(3),
                  '--time': `${p.time}ms`,
                  '--color': p.color,
                } as React.CSSProperties
              }
            >
              <span className="gooey-nav-point block h-full w-full rounded-full" />
            </span>
          ))}
        </span>
      )}

      {/* Interactive crisp tab buttons floating cleanly above the gooey liquid layer */}
      {items.map((item, index) => {
        const selected = item.id === activeId;
        return (
          <button
            key={item.id}
            ref={(el) => {
              buttonRefs.current[item.id] = el;
            }}
            type="button"
            role={role === 'tablist' ? 'tab' : undefined}
            aria-selected={role === 'tablist' ? selected : undefined}
            aria-pressed={role === 'group' ? selected : undefined}
            onClick={() => handleSelect(item.id)}
            onKeyDown={(e) => {
              if (items.length <= 1) return;
              let nextIdx = -1;
              if (e.key === 'ArrowRight') nextIdx = (index + 1) % items.length;
              else if (e.key === 'ArrowLeft') nextIdx = (index - 1 + items.length) % items.length;
              else if (e.key === 'Home') nextIdx = 0;
              else if (e.key === 'End') nextIdx = items.length - 1;
              if (nextIdx >= 0) {
                e.preventDefault();
                const targetItem = items[nextIdx];
                handleSelect(targetItem.id);
                buttonRefs.current[targetItem.id]?.focus();
              }
            }}
            className={`relative z-2 shrink-0 cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-200 ${
              selected ? 'text-fg-inverse' : 'text-fg-muted hover:text-fg'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
