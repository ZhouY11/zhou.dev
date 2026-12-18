import type { FeaturedList } from '@/types/collection';
import type { WorkSummary } from '@/types/work';

import { getCollection } from 'astro:content';

function toWorkSummary(
  work: Awaited<ReturnType<typeof getCollection<'works'>>>[number],
): WorkSummary {
  const { id, data } = work;

  return {
    id,
    title: data.title,
    subtitle: data.subtitle,
    description: data.description,
    overview: data.overview,
    role: data.role,
    year: data.year,
    cover: data.cover.src,
    coverAlt: data.coverAlt,
    tags: data.tags,
    highlights: data.highlights,
    href: `/works/${id}/`,
    website: data.website,
  };
}

export async function getPublishedWorks() {
  const works = await getCollection('works', ({ data }) => !data.draft);

  return works.sort((a, b) => a.data.order - b.data.order);
}

export async function getWorkSummaries(): Promise<WorkSummary[]> {
  const works = await getPublishedWorks();

  return works.map(toWorkSummary);
}

export async function getFeaturedWorks(limit = 3): Promise<FeaturedList<WorkSummary>> {
  const works = await getPublishedWorks();

  return {
    data: works
      .filter(({ data }) => data.featured)
      .slice(0, limit)
      .map(toWorkSummary),
    total: works.length,
  };
}
