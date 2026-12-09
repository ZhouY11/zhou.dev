import type { ReactNode } from 'react';

interface StarBorderProps {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  color?: string;
  speedSeconds?: number;
  onClick?: () => void;
  href?: string;
  type?: 'button' | 'submit' | 'reset';
  ariaLabel?: string;
}

export default function StarBorder({
  children,
  className = '',
  innerClassName = 'px-5 py-2.5 text-xs font-medium',
  color = 'color-mix(in srgb, var(--site-brand) 72%, transparent)',
  speedSeconds = 6,
  onClick,
  href,
  type = 'button',
  ariaLabel,
}: StarBorderProps) {
  const inner = (
    <>
      {/* Orbiting subtle 1px starlight gradient ring */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] p-px"
      >
        <span
          className="star-border-beam absolute top-1/2 left-1/2 aspect-square w-[220%]"
          style={{
            animationDuration: `${speedSeconds}s`,
            background: `conic-gradient(from 0deg, transparent 0deg, ${color} 42deg, color-mix(in srgb, var(--site-highlight) 45%, transparent) 56deg, transparent 98deg, transparent 210deg, color-mix(in srgb, var(--site-accent) 42%, transparent) 245deg, transparent 285deg)`,
          }}
        />
        <span className="absolute inset-px rounded-[inherit] bg-bg-elevated" />
      </span>

      <span
        className={`relative z-10 inline-flex items-center justify-center gap-2 rounded-[inherit] text-fg transition-colors ${innerClassName}`}
      >
        {children}
      </span>
    </>
  );

  const baseClass = `group relative inline-flex items-center justify-center rounded-full bg-highlight/[0.04] hover:bg-highlight/[0.08] shadow-[0_8px_26px_-10px_color-mix(in_srgb,_var(--site-shadow)_75%,_transparent)] transition-all duration-200 hover:-translate-y-0.5 cursor-pointer ${className}`;

  if (href) {
    return (
      <a href={href} aria-label={ariaLabel} className={baseClass}>
        {inner}
      </a>
    );
  }

  return (
    <button type={type} onClick={onClick} aria-label={ariaLabel} className={baseClass}>
      {inner}
    </button>
  );
}
