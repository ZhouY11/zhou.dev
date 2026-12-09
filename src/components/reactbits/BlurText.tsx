import { motion, useReducedMotion } from 'motion/react';

interface BlurTextProps {
  text: string;
  className?: string;
  id?: string;
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span' | 'div';
  segmentBy?: 'chars' | 'words' | 'block';
  delayStep?: number;
  duration?: number;
}

export default function BlurText({
  text,
  className = '',
  id,
  as = 'span',
  segmentBy = 'chars',
  delayStep = 0.032,
  duration = 0.55,
}: BlurTextProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    const Tag = as;
    return (
      <Tag id={id} className={className}>
        {text}
      </Tag>
    );
  }

  if (segmentBy === 'block') {
    const MotionTag = motion[as];
    return (
      <MotionTag
        id={id}
        className={className}
        initial={{ opacity: 0, filter: 'blur(10px)', y: 12 }}
        whileInView={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ duration, ease: [0.16, 1, 0.3, 1] }}
      >
        {text}
      </MotionTag>
    );
  }

  const segments = segmentBy === 'words' ? text.split(/(\s+)/) : Array.from(text);
  const Wrapper = as;

  return (
    <Wrapper id={id} className={className} aria-label={text}>
      {segments.map((seg, idx) => {
        if (/^\s+$/.test(seg)) {
          return (
            <span key={`sp-${idx}`} aria-hidden="true">
              {seg}
            </span>
          );
        }
        return (
          <motion.span
            key={`${seg}-${idx}`}
            aria-hidden="true"
            className="inline-block will-change-[transform,opacity,filter]"
            initial={{ opacity: 0, filter: 'blur(8px)', y: 8 }}
            whileInView={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{
              duration,
              delay: Math.min(idx * delayStep, 0.42),
              ease: [0.16, 1, 0.3, 1],
            }}
          >
            {seg}
          </motion.span>
        );
      })}
    </Wrapper>
  );
}
