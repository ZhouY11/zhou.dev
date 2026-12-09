export interface WorkSummary {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  overview: string;
  role: string;
  year: string;
  cover: string;
  coverAlt: string;

  tags: string[];
  highlights: string[];

  href: string;
  website: string;
}
