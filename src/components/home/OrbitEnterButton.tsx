import { ArrowDown } from 'lucide-react';

import StarBorder from '@/components/reactbits/StarBorder';
import SiteMagnet from '@/components/shared/SiteMagnet';

export default function OrbitEnterButton() {
  const theme = typeof document === 'undefined' ? null : getComputedStyle(document.documentElement);

  const handleEnterOrbit = () => {
    const target = document.getElementById('works');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ behavior: reduce ? 'instant' : 'smooth', block: 'start' });
  };

  return (
    <SiteMagnet>
      <StarBorder
        as="a"
        href="#works"
        className="orbit-enter group"
        color={theme?.getPropertyValue('--site-brand').trim()}
        backgroundColor="var(--site-bg-elevated)"
        textColor="var(--site-fg)"
        borderColor="color-mix(in srgb, var(--site-brand) 10%, transparent)"
        radius={999}
        duration={6}
        trailLength={0.32}
        thickness={3}
        glow={0.75}
        sparkle
        hover="lap"
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          handleEnterOrbit();
        }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 32 32"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          className="size-7 -rotate-20 text-brand motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:rotate-0"
        >
          <ellipse cx="16" cy="16" rx="15" ry="4" opacity="0.6" />
          <circle cx="16" cy="16" r="8.5" fill="var(--site-bg)" />
          <path d="M1 16a15 4 0 0 0 30 0" stroke="var(--site-highlight)" />
        </svg>
        进入轨道
        <ArrowDown
          aria-hidden="true"
          size={17}
          strokeWidth={1.75}
          className="ml-1 text-brand motion-safe:transition-transform motion-safe:group-hover:translate-y-0.5"
        />
      </StarBorder>
    </SiteMagnet>
  );
}
