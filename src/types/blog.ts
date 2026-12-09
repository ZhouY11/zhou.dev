export interface BlogSearchItem {
  title: string;
  description: string;
  tags: string[];
  href: string;
}

export interface PostSummary {
  id: string;
  title: string;
  description: string;
  category: string;
  tags: string[];

  publishedAt: Date;

  href: string;
}
