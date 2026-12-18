import type { ProjectSummary } from '@/types/project';

import { ArrowRight, ArrowUpRight, GitBranch, Globe } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useRef, useState } from 'react';

import BlurHeading from '@/components/shared/BlurHeading';
import DecodeLabel from '@/components/shared/DecodeLabel';
import GlassCard from '@/components/shared/GlassCard';
import { toIndexLabel } from '@/lib/utils';

interface Props {
  projects: ProjectSummary[];
  totalCount?: number;
}

export default function ProjectShowcase({ projects, totalCount = projects.length }: Props) {
  const [activeId, setActiveId] = useState(projects[0]?.id ?? '');
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const prefersReduced = useReducedMotion();

  if (projects.length === 0) return null;

  const activeIndex = Math.max(
    0,
    projects.findIndex((p) => p.id === activeId),
  );
  const activeProject = projects[activeIndex] ?? projects[0];
  const indexLabel = toIndexLabel(activeIndex + 1);
  const totalLabel = toIndexLabel(projects.length);

  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <div className="mb-7 flex flex-col justify-between gap-4 sm:mb-10 md:flex-row md:items-end">
        <div>
          <p className="font-mono-tabular mb-2 text-xs text-fg-muted">
            <DecodeLabel text="BUILT WITH INTENTION" />
          </p>
          <BlurHeading
            id="engineering-heading"
            text="一些真实项目中的工程实践。"
            className="max-w-xl font-heading text-2xl font-semibold tracking-tight text-fg sm:text-4xl"
          />
          <p className="mt-3 text-[0.9375rem] leading-7 text-pretty text-fg-secondary sm:text-base">
            回到真实业务，记录问题、约束、技术决策，以及方案最终带来的变化。
          </p>
        </div>

        <a
          href="/projects/"
          className="group inline-flex shrink-0 items-center gap-1.5 self-start text-sm text-fg-secondary transition-colors hover:text-fg md:self-end"
        >
          <span className="font-mono-tabular">全部 {totalCount} 项实践索引</span>
          <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </a>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 border-t border-highlight/12 pt-8 sm:pt-10 lg:grid-cols-12 lg:gap-10">
        {/* Left: Independent Project Selector Rail */}
        <div
          role="tablist"
          aria-orientation="vertical"
          aria-label="选择工程实践项目"
          className="space-y-3 lg:col-span-5"
        >
          {projects.map((item, idx) => {
            const isSelected = item.id === activeProject.id;
            const num = toIndexLabel(idx + 1);
            return (
              <button
                key={item.id}
                ref={(el) => {
                  tabRefs.current[item.id] = el;
                }}
                type="button"
                role="tab"
                id={`project-tab-${item.id}`}
                aria-selected={isSelected}
                aria-controls="project-panel"
                tabIndex={isSelected ? 0 : -1}
                onClick={() => setActiveId(item.id)}
                onKeyDown={(e) => {
                  if (projects.length <= 1) return;
                  let nextIdx = -1;
                  if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
                    nextIdx = (idx + 1) % projects.length;
                  } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
                    nextIdx = (idx - 1 + projects.length) % projects.length;
                  } else if (e.key === 'Home') {
                    nextIdx = 0;
                  } else if (e.key === 'End') {
                    nextIdx = projects.length - 1;
                  }
                  if (nextIdx >= 0) {
                    e.preventDefault();
                    const target = projects[nextIdx];
                    setActiveId(target.id);
                    tabRefs.current[target.id]?.focus();
                  }
                }}
                className={`group relative w-full cursor-pointer overflow-hidden rounded-panel border px-4 py-4 text-left backdrop-blur-md transition-colors duration-200 sm:px-5 sm:py-4 ${
                  isSelected
                    ? 'border-brand/50 bg-highlight/8 shadow-[0_0_28px_-10px_color-mix(in_srgb,var(--site-brand)_38%,transparent)]'
                    : 'border-highlight/10 bg-highlight/2 hover:border-highlight/25 hover:bg-highlight/4'
                }`}
              >
                <div className="font-mono-tabular relative z-10 mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                  <span
                    className={`inline-flex items-center gap-2 transition-colors ${
                      isSelected ? 'text-brand-text' : 'text-fg-muted'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 shrink-0 rounded-full transition-all duration-200 ${
                        isSelected
                          ? 'scale-100 bg-brand shadow-[0_0_8px_color-mix(in_srgb,var(--site-brand)_95%,transparent)]'
                          : 'scale-[0.6] bg-highlight/25 group-hover:bg-highlight/50'
                      }`}
                    />
                    <span>
                      {num} · {item.role}
                    </span>
                  </span>
                  <span className={isSelected ? 'text-fg' : 'text-fg-subtle'}>{item.year}</span>
                </div>

                <div
                  className={`relative z-10 text-[15px] leading-snug font-medium transition-colors sm:text-base ${
                    isSelected ? 'text-fg' : 'text-fg-secondary group-hover:text-fg'
                  }`}
                >
                  {item.title}
                </div>

                {item.tags.length > 0 && (
                  <div className="relative z-10 mt-2 flex items-center justify-between gap-3">
                    <span className="font-mono-tabular flex flex-wrap gap-x-3 gap-y-1 text-xs leading-relaxed text-fg-muted">
                      {item.tags.map((tag) => (
                        <span className="wrap-anywhere" key={tag}>
                          {tag}
                        </span>
                      ))}
                    </span>
                    <ArrowRight
                      aria-hidden="true"
                      className={`h-3.5 w-3.5 shrink-0 transition-all duration-200 ${
                        isSelected
                          ? 'translate-x-0 text-fg opacity-100'
                          : '-translate-x-1 text-fg-subtle opacity-0 group-hover:translate-x-0 group-hover:opacity-65'
                      }`}
                    />
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Right: Active Project Summary Detail Stage */}
        <div
          className="min-w-0 lg:col-span-7"
          role="tabpanel"
          id="project-panel"
          aria-labelledby={`project-tab-${activeProject.id}`}
        >
          <GlassCard className="p-5! sm:p-8!">
            <AnimatePresence initial={false} mode="wait">
              <motion.div
                key={activeProject.id}
                initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              >
                {/* Metadata Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-highlight/10 pb-4">
                  <div className="font-mono-tabular flex flex-wrap gap-x-3 gap-y-1 text-xs leading-relaxed text-fg-secondary">
                    <span>
                      {indexLabel} / {totalLabel} · {activeProject.year}
                    </span>
                    <span>{activeProject.role}</span>
                  </div>

                  {(activeProject.website || activeProject.repository) && (
                    <div className="font-mono-tabular flex items-center gap-4 text-xs">
                      {activeProject.website && (
                        <a
                          href={activeProject.website}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-fg-secondary transition-colors hover:text-fg"
                        >
                          <Globe className="h-3.5 w-3.5 text-brand-text" aria-hidden="true" />
                          <span>在线站点</span>
                        </a>
                      )}
                      {activeProject.repository && (
                        <a
                          href={activeProject.repository}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-fg-secondary transition-colors hover:text-fg"
                        >
                          <GitBranch className="h-3.5 w-3.5 text-brand-text" aria-hidden="true" />
                          <span>源码仓库</span>
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {/* Title & Overview Description */}
                <div className="mt-5">
                  <h3 className="mb-3 font-heading text-xl leading-snug font-semibold tracking-tight text-fg sm:text-[1.75rem]">
                    {activeProject.title}
                  </h3>
                  <p className="text-[0.9375rem] leading-[1.7] text-fg-secondary sm:text-base">
                    {activeProject.description}
                  </p>
                </div>

                {/* Clean Typographic Stack / Tags */}
                {activeProject.tags.length > 0 && (
                  <div className="font-mono-tabular mt-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-fg-on-glass">
                    {activeProject.tags.map((tag, idx) => (
                      <span key={tag} className="inline-flex items-center gap-3">
                        {idx > 0 && (
                          <span className="text-highlight/30" aria-hidden="true">
                            /
                          </span>
                        )}
                        <span>{tag}</span>
                      </span>
                    ))}
                  </div>
                )}

                {/* Engineering Highlights */}
                {activeProject.highlights.length > 0 && (
                  <div className="mt-6 border-t border-highlight/10 pt-5">
                    <div className="font-mono-tabular mb-3 text-xs text-fg-muted">
                      核心工程实践 · Highlights
                    </div>
                    <ul className="space-y-2.5">
                      {activeProject.highlights.map((highlight, idx) => (
                        <motion.li
                          key={highlight}
                          initial={prefersReduced ? false : { opacity: 0, x: -6 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{
                            duration: 0.22,
                            delay: prefersReduced ? 0 : idx * 0.045,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          className="flex items-start gap-3 rounded-control border border-highlight/6 bg-highlight/2.5 px-3.5 py-2.5 transition-colors hover:border-brand/30 hover:bg-highlight/[0.045]"
                        >
                          <span className="font-mono-tabular shrink-0 pt-0.5 text-xs text-brand-text">
                            0{idx + 1}
                          </span>
                          <span className="text-sm leading-relaxed text-fg-secondary">
                            {highlight}
                          </span>
                        </motion.li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Detail Route Action */}
                <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-highlight/10 pt-5">
                  <a
                    href={activeProject.href}
                    className="group inline-flex items-center gap-1.5 text-sm font-medium text-fg transition-colors hover:text-brand-text"
                  >
                    <span>
                      {activeProject.href.startsWith('/notes/')
                        ? '阅读关联技术复盘'
                        : '查看项目实践目录'}
                    </span>
                    <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </a>
                </div>
              </motion.div>
            </AnimatePresence>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
