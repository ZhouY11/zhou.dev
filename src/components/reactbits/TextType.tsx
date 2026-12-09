import { useEffect, useState, useSyncExternalStore } from 'react';

interface TextTypeProps {
  texts: string[];
  typingSpeed?: number;
  deletingSpeed?: number;
  pauseDuration?: number;
  initialDelay?: number;
  cursorCharacter?: string;
  className?: string;
  cursorClassName?: string;
}

const EMPTY_TEXTS = [''];
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

function getReducedMotionSnapshot() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getServerReducedMotionSnapshot() {
  return false;
}

interface TypingState {
  textIndex: number;
  characterCount: number;
  phase: 'initial' | 'typing' | 'pausing' | 'deleting';
}

/**
 * ReactBits-inspired TextType typewriter component.
 * Types from character 0 immediately on mount so visitors see the live
 * typewriter cadence right away while preserving screen-reader full text.
 */
export default function TextType({
  texts,
  typingSpeed = 40,
  deletingSpeed = 20,
  pauseDuration = 2400,
  initialDelay = 160,
  cursorCharacter = '_',
  className = '',
  cursorClassName = '',
}: TextTypeProps) {
  const safeTexts = texts.length > 0 ? texts : EMPTY_TEXTS;
  const [{ textIndex, characterCount, phase }, setTypingState] = useState<TypingState>({
    textIndex: 0,
    characterCount: 0,
    phase: 'initial',
  });
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getServerReducedMotionSnapshot,
  );
  const currentFull = safeTexts[reducedMotion ? 0 : textIndex % safeTexts.length];
  const displayed = reducedMotion ? currentFull : currentFull.slice(0, characterCount);

  useEffect(() => {
    if (reducedMotion) return;

    const nextChar = currentFull[characterCount];
    const jitter =
      nextChar === '·' || nextChar === ' '
        ? typingSpeed * 0.55
        : typingSpeed + (Math.random() - 0.5) * 14;
    const delay =
      phase === 'initial'
        ? initialDelay
        : phase === 'pausing'
          ? pauseDuration
          : phase === 'deleting'
            ? deletingSpeed
            : Math.max(18, jitter);

    const timer = window.setTimeout(() => {
      setTypingState((previous) => {
        if (phase === 'initial') {
          return { ...previous, phase: currentFull.length === 0 ? 'pausing' : 'typing' };
        }
        if (phase === 'typing') {
          const nextCount = Math.min(characterCount + 1, currentFull.length);
          return {
            ...previous,
            characterCount: nextCount,
            phase: nextCount === currentFull.length ? 'pausing' : 'typing',
          };
        }
        if (phase === 'pausing' && characterCount > 0) {
          return { ...previous, phase: 'deleting' };
        }
        if (phase === 'deleting' && characterCount > 1) {
          return { ...previous, characterCount: characterCount - 1 };
        }
        const nextIndex = (textIndex + 1) % safeTexts.length;
        return {
          textIndex: nextIndex,
          characterCount: 0,
          phase: safeTexts[nextIndex].length === 0 ? 'pausing' : 'typing',
        };
      });
    }, delay);

    return () => window.clearTimeout(timer);
  }, [
    characterCount,
    currentFull,
    phase,
    textIndex,
    safeTexts,
    typingSpeed,
    deletingSpeed,
    pauseDuration,
    initialDelay,
    reducedMotion,
  ]);

  return (
    <span className={`relative grid w-full text-left ${className}`}>
      {safeTexts.map((line, index) => (
        <span
          key={`${index}-${line}`}
          aria-hidden="true"
          className="pointer-events-none invisible col-start-1 row-start-1 select-none"
        >
          {'\u200B'}
          {line}
          {!reducedMotion && line.length > 0 && (
            <span className={`ml-1 inline-block font-semibold ${cursorClassName}`}>
              {cursorCharacter}
            </span>
          )}
        </span>
      ))}
      <span className="col-start-1 row-start-1">
        <span className="sr-only">{currentFull}</span>
        <span aria-hidden="true">
          {'\u200B'}
          {displayed}
          {!reducedMotion && (
            <span
              aria-hidden="true"
              className={`text-type-cursor inline-block ${displayed ? 'ml-1' : 'ml-0'} font-semibold text-brand ${cursorClassName}`}
            >
              {cursorCharacter}
            </span>
          )}
        </span>
      </span>
    </span>
  );
}
