import { ArrowUp } from 'lucide-react';

import SpecularButton from '@/components/reactbits/SpecularButton';
import SiteMagnet from '@/components/shared/SiteMagnet';
import { useTextMotion } from '@/components/shared/useTextMotion';
export default function ReturnToOriginButton() {
  const animated = useTextMotion();
  const handleReturn = () => {
    window.dispatchEvent(new CustomEvent('blackhole:return-to-origin'));
    document.getElementById('main-content')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: animated ? 'smooth' : 'instant' });
  };

  const content = (
    <>
      <span className="grid size-7 place-items-center rounded-full bg-brand/10 text-brand">
        <ArrowUp size={16} strokeWidth={1.7} aria-hidden="true" />
      </span>
      回到视界起点
    </>
  );

  if (!animated) {
    return (
      <a
        href="#main-content"
        className="return-to-origin inline-flex items-center rounded-full bg-brand/10 px-5 py-2.5 text-sm font-medium text-fg"
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          handleReturn();
        }}
      >
        {content}
      </a>
    );
  }

  const theme = getComputedStyle(document.documentElement);
  return (
    <SiteMagnet>
      <SpecularButton
        className="return-to-origin"
        size="sm"
        radius={999}
        tint="var(--site-brand)"
        tintOpacity={0.1}
        blur={12}
        textColor="var(--site-fg)"
        lineColor={theme.getPropertyValue('--site-fg').trim()}
        baseColor={theme.getPropertyValue('--site-fg-subtle').trim()}
        idleIntensity={0.5}
        thickness={1.5}
        proximity={150}
        onClick={handleReturn}
      >
        {content}
      </SpecularButton>
    </SiteMagnet>
  );
}
