import { ArrowDown } from 'lucide-react';

import Magnet from '@/components/reactbits/Magnet';

export default function OrbitEnterButton() {
  const handleEnterOrbit = () => {
    const target = document.querySelector('[data-horizon-anchor], #works, #projects');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <Magnet strength={0.18}>
      <button
        type="button"
        onClick={handleEnterOrbit}
        className="scifi-orbit-cta group relative inline-flex cursor-pointer items-center gap-3.5 overflow-hidden rounded-full border border-brand/35 bg-bg-elevated/88 px-6 py-3 shadow-[0_0_28px_-10px_color-mix(in_srgb,_var(--site-brand)_45%,_transparent),inset_0_1px_0_color-mix(in_srgb,_var(--site-highlight)_22%,_transparent)] transition-all duration-300 hover:border-fg/70 hover:bg-bg-muted/92"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-8 left-8 h-px bg-linear-to-r from-transparent via-brand/65 to-transparent"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-8 bottom-0 left-8 h-px bg-linear-to-r from-transparent via-accent/45 to-transparent"
        />

        <span
          aria-hidden="true"
          className="h-6 w-0.5 rounded-full bg-linear-to-b from-fg via-brand to-transparent opacity-80 transition-opacity group-hover:opacity-100"
        />

        <svg
          width="19"
          height="19"
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
          className="shrink-0 text-brand transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:rotate-45 group-hover:text-fg"
        >
          <circle
            cx="10"
            cy="10"
            r="7.5"
            stroke="currentColor"
            strokeOpacity="0.45"
            strokeWidth="1"
            strokeDasharray="2.5 2.5"
          />
          <circle cx="10" cy="10" r="2.2" fill="currentColor" />
          <path
            d="M10 1.2V4M10 16V18.8M1.2 10H4M16 10H18.8"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>

        <span className="flex flex-col items-start pr-1 text-left leading-tight">
          <span className="inline-flex items-center gap-2 text-xs font-medium tracking-wide text-fg sm:text-sm">
            <span>进入轨道</span>
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-brand shadow-[0_0_8px_color-mix(in_srgb,_var(--site-brand)_90%,_transparent)] group-hover:bg-fg"
            />
          </span>
          <span className="font-mono-tabular mt-0.5 text-[9px] tracking-[0.18em] text-brand/80 uppercase">
            ORBIT · ENTER
          </span>
        </span>

        <ArrowDown
          className="h-3.5 w-3.5 text-brand transition-all group-hover:translate-y-0.5 group-hover:text-fg"
          aria-hidden="true"
        />
      </button>
    </Magnet>
  );
}
