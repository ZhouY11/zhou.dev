import type { PostSummary } from '@/types/blog';

import { ArrowRight } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useMemo, useState } from 'react';

import { formatDate } from '@/lib/date';

import BlurText from '../reactbits/BlurText';
import DecryptedText from '../reactbits/DecryptedText';
import GooeyNav from '../reactbits/GooeyNav';
import SpotlightCard from '../reactbits/SpotlightCard';

interface Props {
  posts: PostSummary[];
}

export default function PostExcerpt({ posts }: Props) {
  const categories = useMemo(
    () => ['全部', ...Array.from(new Set(posts.map((n) => n.category)))],
    [posts],
  );
  const [selectedCategory, setSelectedCategory] = useState('全部');
  const prefersReduced = useReducedMotion();

  const visiblePosts = useMemo(
    () =>
      selectedCategory === '全部' ? posts : posts.filter((n) => n.category === selectedCategory),
    [posts, selectedCategory],
  );

  return (
    <div className="mx-auto max-w-5xl px-5 sm:px-8">
      <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div>
          <p className="font-mono-tabular mb-2 text-xs text-fg-muted">
            <DecryptedText text="POSTS & THOUGHTS" />
          </p>
          <BlurText
            as="h2"
            id="posts-heading"
            text="思考的痕迹。"
            className="font-heading text-2xl font-semibold tracking-tight text-fg sm:text-4xl"
          />
          <p className="mt-4 leading-7 text-fg-muted">
            这里主要记录踩过的坑、工程化、性能优化，以及我正在学习的 AI Agent。
          </p>
        </div>

        <GooeyNav
          role="group"
          ariaLabel="按分类筛选文章"
          activeId={selectedCategory}
          onSelect={setSelectedCategory}
          items={categories.map((cat) => ({ id: cat, label: cat }))}
        />
      </div>

      <div className="space-y-4">
        <AnimatePresence initial={false} mode="popLayout">
          {visiblePosts.map((post) => {
            return (
              <motion.div
                key={post.id}
                layout={!prefersReduced}
                initial={prefersReduced ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              >
                <SpotlightCard
                  as="article"
                  className="group rounded-2xl border border-highlight/10 bg-bg-elevated/75 px-5 py-6 transition-colors hover:border-highlight/22 sm:px-7 sm:py-7"
                  spotlightColor="color-mix(in srgb, var(--site-brand) 13%, transparent)"
                  borderGlowColor="color-mix(in srgb, var(--site-fg) 28%, transparent)"
                  radius={340}
                >
                  <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-12 md:gap-6">
                    {/* Primary article link */}
                    <a
                      href={post.href}
                      className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand md:col-span-10"
                    >
                      <h3 className="mb-2 font-heading text-xl leading-snug font-semibold text-fg transition-colors group-hover:text-brand sm:text-2xl">
                        {post.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-fg-muted sm:text-[15px]">
                        {post.description}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {post.tags.slice(0, 3).map((tag, index) => (
                          <span key={index} className="text-xs text-fg-subtle">
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </a>

                    {/* Sibling interactive actions (no nested buttons inside anchor) */}
                    <div className="flex justify-between gap-2.5 pt-1 md:col-span-2 md:flex-col md:items-end">
                      <a
                        href={post.href}
                        className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap text-brand transition-colors hover:text-fg"
                      >
                        <span>阅读全文</span>
                        <ArrowRight
                          className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </a>
                      <div className="font-mono-tabular flex flex-wrap items-center gap-2 pt-1 text-xs whitespace-nowrap text-fg-subtle md:col-span-3">
                        <span>{formatDate(post.publishedAt)}</span>
                      </div>
                    </div>
                  </div>
                </SpotlightCard>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
