import type { PostSummary } from '@/types/blog';

import { ArrowRight } from 'lucide-react';
import { AnimatePresence, motion, type Transition } from 'motion/react';
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import GlassCard from '@/components/shared/GlassCard';
import { formatDate } from '@/lib/date';

import DecryptedText from '../reactbits/DecryptedText';
import BlurHeading from '../shared/BlurHeading';

interface Props {
  posts: PostSummary[];
}

const listTransition: Transition = { duration: 0.25, ease: [0.16, 1, 0.3, 1] };
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void) {
  const preference = window.matchMedia(REDUCED_MOTION_QUERY);
  preference.addEventListener('change', onChange);
  return () => preference.removeEventListener('change', onChange);
}

function getReducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

export default function PostExcerpt({ posts }: Props) {
  const categories = useMemo(
    () => ['全部', ...Array.from(new Set(posts.map((n) => n.category)))],
    [posts],
  );
  const [selectedCategory, setSelectedCategory] = useState('全部');
  const filterRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useSyncExternalStore<boolean | null>(
    subscribeReducedMotion,
    getReducedMotion,
    () => null,
  );
  const animateList = prefersReduced === false;

  useLayoutEffect(() => {
    // A lens drag can change selection through a synthetic click without moving focus.
    const filter = filterRef.current;
    const focused = document.activeElement;
    if (!filter?.contains(focused) || !focused?.matches('[role="radio"][aria-checked="false"]')) {
      return;
    }
    filter.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus({
      preventScroll: true,
    });
  }, [selectedCategory]);

  const visiblePosts = useMemo(
    () =>
      selectedCategory === '全部' ? posts : posts.filter((n) => n.category === selectedCategory),
    [posts, selectedCategory],
  );

  return (
    <div className="mx-auto max-w-5xl px-5 sm:px-8">
      <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
        <div>
          <p className="font-mono-tabular mb-2 text-xs text-fg-muted">
            <DecryptedText text="POSTS & THOUGHTS" />
          </p>
          <BlurHeading
            id="posts-heading"
            text="思考的痕迹。"
            className="font-heading text-2xl font-semibold tracking-tight text-fg sm:text-4xl"
          />
          <p className="mt-4 leading-7 text-fg-muted">
            这里主要记录踩过的坑、工程化、性能优化，以及我正在学习的 AI Agent。
          </p>
        </div>

        {prefersReduced !== null && (
          <div
            ref={filterRef}
            className="-m-2 max-w-[calc(100%+1rem)] self-start overflow-x-auto p-2 md:self-auto md:overflow-visible"
          >
            <GlassTabs
              aria-label="按分类筛选文章"
              value={selectedCategory}
              onValueChange={setSelectedCategory}
              options={categories.map((category) => ({ value: category, label: category }))}
              size="md"
              className="post-category-tabs"
              highlightClassName="post-category-tab-highlight"
            />
          </div>
        )}
      </div>

      {visiblePosts.length > 0 && (
        <motion.div layout={animateList ? 'size' : false} transition={listTransition}>
          <GlassCard className="post-excerpt-list">
            <AnimatePresence initial={false} mode="popLayout">
              {visiblePosts.map((post) => (
                <motion.article
                  key={post.id}
                  layout={animateList}
                  initial={animateList ? { opacity: 0, y: 12 } : false}
                  animate={animateList ? { opacity: 1, y: 0 } : undefined}
                  exit={animateList ? { opacity: 0, y: -8 } : undefined}
                  transition={listTransition}
                >
                  <a
                    href={post.href}
                    aria-label={`阅读全文：${post.title}`}
                    className="post-excerpt-link group grid gap-4 px-4 py-5 motion-safe:transition-colors sm:px-7 sm:py-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-8"
                  >
                    <div className="min-w-0 wrap-anywhere">
                      <h3 className="font-heading text-lg leading-snug font-semibold text-fg group-hover:text-brand group-focus-visible:text-brand motion-safe:transition-colors sm:text-xl">
                        {post.title}
                      </h3>
                      <p className="mt-2 max-w-[74ch] text-sm leading-relaxed text-pretty text-fg-muted sm:text-[15px]">
                        {post.description}
                      </p>
                      {post.tags.length > 0 && (
                        <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-fg-subtle">
                          {post.tags.slice(0, 3).map((tag, index) => (
                            <li key={index}>#{tag}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-highlight/10 pt-3 md:flex-col md:items-end md:border-t-0 md:pt-0">
                      <time
                        dateTime={post.publishedAt.toISOString()}
                        className="font-mono-tabular text-xs text-fg-subtle"
                      >
                        {formatDate(post.publishedAt)}
                      </time>
                      <span className="inline-flex items-center gap-2 text-xs font-medium whitespace-nowrap text-brand">
                        阅读全文
                        <span className="grid size-7 place-items-center rounded-full border border-brand/24 bg-brand-soft group-hover:border-brand/50 group-focus-visible:border-brand/50 motion-safe:transition-colors">
                          <ArrowRight className="size-3.5" aria-hidden="true" />
                        </span>
                      </span>
                    </div>
                  </a>
                </motion.article>
              ))}
            </AnimatePresence>
          </GlassCard>
        </motion.div>
      )}
    </div>
  );
}
