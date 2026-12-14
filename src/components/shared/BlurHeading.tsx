import { useSyncExternalStore } from 'react';

import BlurText from '@/components/reactbits/BlurText';

const MOTION_QUERY = '(prefers-reduced-motion: no-preference)';

function subscribe(onChange: () => void) {
  const query = window.matchMedia(MOTION_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function canAnimate() {
  return typeof IntersectionObserver === 'function' && window.matchMedia(MOTION_QUERY).matches;
}

const serverSnapshot = () => false;

interface Props {
  id: string;
  text: string;
  className?: string;
}

export default function BlurHeading({ id, text, className }: Props) {
  const animated = useSyncExternalStore(subscribe, canAnimate, serverSnapshot);

  return (
    <div className={className}>
      <h2 id={id} className={animated ? 'sr-only' : undefined}>
        {text}
      </h2>
      {animated && (
        <div aria-hidden="true">
          <BlurText
            text={text}
            className="block! [&>.inline-flex]:contents"
            animateBy="letters"
            direction="bottom"
            delay={22}
            stepDuration={0.3}
            blur={5}
            distance={6}
            fromColor="var(--site-brand)"
          />
        </div>
      )}
    </div>
  );
}
