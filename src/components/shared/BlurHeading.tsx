import BlurText from '@/components/reactbits/BlurText';

import { useTextMotion } from './useTextMotion';

interface Props {
  id: string;
  text: string;
  className?: string;
}

export default function BlurHeading({ id, text, className }: Props) {
  const animated = useTextMotion();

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
