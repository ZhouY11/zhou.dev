import type { BlogSeriesId } from '@/config/blog-series';
import type { PostSummary } from '@/types/blog';
import type { FeaturedList } from '@/types/collection';

import { getCollection } from 'astro:content';

import {
  buildBlogSeries,
  buildBlogTags,
  buildRelatedPosts,
  buildSeriesContext,
  filterPostsBySeries,
  filterPostsByTag,
} from '@/lib/blog-taxonomy';

function toPostSummary(
  blog: Awaited<ReturnType<typeof getCollection<'blog'>>>[number],
): PostSummary {
  const { id, data } = blog;

  return {
    id,
    title: data.title,
    description: data.description,
    category: data.category,
    tags: data.tags,
    publishedAt: data.publishedAt,
    href: `/blog/${id}/`,
  };
}

export async function getPublishedPosts() {
  const posts = await getCollection('blog', ({ data }) => {
    return !data.draft;
  });

  return posts.sort((a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime());
}

export async function getFeaturedPosts(limit = 3): Promise<FeaturedList<PostSummary>> {
  const posts = await getPublishedPosts();

  return {
    data: posts
      .filter(({ data }) => data.featured)
      .slice(0, limit)
      .map(toPostSummary),
    total: posts.length,
  };
}

export async function getBlogTags() {
  const posts = await getPublishedPosts();

  return buildBlogTags(posts);
}

export async function getPostsByTag(tagSlug: string) {
  const posts = await getPublishedPosts();

  return filterPostsByTag(posts, tagSlug);
}

export async function getBlogSeriesList() {
  const posts = await getPublishedPosts();

  return buildBlogSeries(posts);
}

export async function getPostsBySeries(seriesId: BlogSeriesId) {
  const posts = await getPublishedPosts();

  return filterPostsBySeries(posts, seriesId);
}

export async function getBlogPostNavigation(
  currentPost: Awaited<ReturnType<typeof getPublishedPosts>>[number],
) {
  const posts = await getPublishedPosts();

  return {
    series: buildSeriesContext(posts, currentPost),

    relatedPosts: buildRelatedPosts(posts, currentPost, 3),
  };
}
