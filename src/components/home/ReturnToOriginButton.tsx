import { ArrowUp } from 'lucide-react';

import Magnet from '@/components/reactbits/Magnet';
import StarBorder from '@/components/reactbits/StarBorder';

export default function ReturnToOriginButton() {
  return (
    <Magnet strength={0.18}>
      <StarBorder
        as="a"
        href="#main-content"
        className="return-to-origin site-nav-glass"
        color="#6038de"
        trailColor="#6038de"
        duration={6}
        direction="clockwise"
        stars={1}
        trailLength={0.3}
        thickness={1}
        radius={999}
        glow={0.7}
        hover="lap"
        sparkle
        clickPulse
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          window.dispatchEvent(new CustomEvent('blackhole:return-to-origin'));
          document.getElementById('main-content')?.focus({ preventScroll: true });
          const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          window.scrollTo({ top: 0, behavior: reduce ? 'instant' : 'smooth' });
        }}
      >
        <span className="grid size-7 place-items-center rounded-full bg-brand/10 text-brand">
          <ArrowUp size={16} strokeWidth={1.7} aria-hidden="true" />
        </span>
        <span className="text-sm font-medium tracking-wide">回到视界起点</span>
      </StarBorder>
    </Magnet>
  );
}
