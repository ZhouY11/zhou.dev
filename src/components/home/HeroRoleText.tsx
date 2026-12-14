import TextType from '@/components/reactbits/TextType';
import { useTextMotion } from '@/components/shared/useTextMotion';

export default function HeroRoleText({ lines }: { lines: string[] }) {
  const animated = useTextMotion();
  if (!animated) return <span>{lines[0]}</span>;

  return (
    <TextType
      as="span"
      text={lines}
      typingSpeed={55}
      pauseDuration={2000}
      deletingSpeed={22}
      deleteMode="backspace"
      typeEffect="blur"
      mistakes={0}
      cursorGlide
      showCursor
      cursorStyle="underscore"
      cursorColor="var(--site-accent)"
      cursorBlinkDuration={0.6}
      prefixColor="var(--site-accent)"
      cursorCharacter="_"
      prefix=""
      startOnVisible
    />
  );
}
