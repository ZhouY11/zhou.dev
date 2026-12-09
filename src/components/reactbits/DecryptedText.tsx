import { useCallback, useEffect, useRef, useState } from 'react';

interface DecryptedTextProps {
  text: string;
  className?: string;
  animateOn?: 'view' | 'hover' | 'both';
  speedMs?: number;
}

const GLYPHS = '0123456789ABCDEF·*+-/';

export default function DecryptedText(props: DecryptedTextProps) {
  // A new text starts a fresh animation and cleans up the previous timer.
  return <DecryptedTextAnimation key={props.text} {...props} />;
}

function DecryptedTextAnimation({
  text,
  className = '',
  animateOn = 'both',
  speedMs = 26,
}: DecryptedTextProps) {
  const [displayText, setDisplayText] = useState(text);
  const elRef = useRef<HTMLSpanElement | null>(null);
  const hasPlayedViewRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const runScramble = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setDisplayText(text);
      return;
    }

    const chars = Array.from(text);
    const totalSteps = Math.max(chars.length, 1);
    let step = 0;

    timerRef.current = window.setInterval(() => {
      step += 1.4;
      const resolvedCount = Math.floor(step);
      const next = chars
        .map((ch, idx) => {
          if (ch === ' ' || ch === '·' || idx < resolvedCount) {
            return ch;
          }
          if (idx > resolvedCount + 3) {
            return ch;
          }
          return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        })
        .join('');

      setDisplayText(next);

      if (resolvedCount >= totalSteps) {
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setDisplayText(text);
      }
    }, speedMs);
  }, [text, speedMs]);

  useEffect(() => {
    const node = elRef.current;
    if (!node || (animateOn !== 'view' && animateOn !== 'both')) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !hasPlayedViewRef.current) {
          hasPlayedViewRef.current = true;
          runScramble();
          observer.disconnect();
        }
      },
      { threshold: 0.3 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [animateOn, runScramble]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [runScramble]);

  return (
    <span
      ref={elRef}
      onMouseEnter={animateOn === 'hover' || animateOn === 'both' ? runScramble : undefined}
      className={className}
    >
      {displayText}
    </span>
  );
}
