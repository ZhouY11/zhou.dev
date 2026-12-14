import DecryptedText from '@/components/reactbits/DecryptedText';

import { useTextMotion } from './useTextMotion';

export default function DecodeLabel({ text }: { text: string }) {
  const animated = useTextMotion();
  if (!animated) return <span>{text}</span>;

  return (
    <DecryptedText
      key={text}
      text={text}
      animateOn="inViewHover"
      sequential
      speed={60}
      hoverRadius={100}
      characters="0123456789ABCDEF"
      scrambleColor="var(--site-brand)"
    />
  );
}
