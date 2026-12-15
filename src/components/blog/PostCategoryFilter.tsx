import type { KeyboardEvent } from 'react';

import { useLayoutEffect, useRef } from 'react';

import GooeyNav from '@/components/reactbits/GooeyNav';

interface Props {
  categories: string[];
  value: string;
  onChange: (category: string) => void;
  reducedMotion: boolean;
}

export default function PostCategoryFilter({ categories, value, onChange, reducedMotion }: Props) {
  const group = useRef<HTMLDivElement>(null);
  const activeIndex = categories.indexOf(value);
  const theme = getComputedStyle(document.documentElement);
  const brand = theme.getPropertyValue('--site-brand').trim();
  const accent = theme.getPropertyValue('--site-accent').trim();

  useLayoutEffect(() => {
    // GooeyNav exposes page navigation by default. These buttons filter one list in place.
    const root = group.current;
    if (!root) return;
    // Without WebGL the pill jumps immediately, while the duplicate text still animates.
    const fallback = root.querySelector('canvas')?.style.display === 'none';
    root.toggleAttribute('data-static', reducedMotion || fallback);
    root.querySelectorAll('nav, ul, li').forEach((node) => node.setAttribute('role', 'none'));
    root.querySelectorAll('button').forEach((button, index) => {
      button.removeAttribute('aria-current');
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-checked', String(index === activeIndex));
      button.tabIndex = index === activeIndex ? 0 : -1;
    });
  }, [activeIndex, categories, reducedMotion]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const count = categories.length;
    const nextIndex: Record<string, number> = {
      ArrowRight: (activeIndex + 1) % count,
      ArrowDown: (activeIndex + 1) % count,
      ArrowLeft: (activeIndex + count - 1) % count,
      ArrowUp: (activeIndex + count - 1) % count,
      Home: 0,
      End: count - 1,
    };
    const next = nextIndex[event.key];
    if (next === undefined) return;
    event.preventDefault();
    event.currentTarget.querySelectorAll('button')[next].focus();
    onChange(categories[next]);
  }

  return (
    <div
      ref={group}
      role="radiogroup"
      aria-label="按分类筛选文章"
      className="post-category-filter"
      onKeyDown={handleKeyDown}
    >
      <GooeyNav
        items={categories.map((label) => ({ label }))}
        activeIndex={activeIndex}
        onChange={(index) => onChange(categories[index])}
        color={brand}
        colors={[brand, accent]}
        activeTextColor="var(--site-brand-foreground)"
        frame={false}
        hoverEffect={!reducedMotion}
        animationTime={420}
        timeVariance={140}
        particleCount={10}
        spread={30}
        wobble={0.35}
      />
    </div>
  );
}
