export type SectionType =
  | "featured"
  | "latest"
  | "recommended"
  | "huyen-huyen"
  | "co-trang";

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
}

export interface Episode {
  id: string;
  episodeNumber: number;
  title: string;
  rumbleId: string;
  embedUrl: string;
  watchUrl?: string;
  durationSec?: number;
  views?: number;
  addedAt: string;
}

export interface Series {
  id: string;
  slug: string;
  title: string;
  category: string;
  rating?: number;
  views: number;
  viewsLabel?: string;
  timeLabel?: string;
  posterUrl: string;
  bannerUrl?: string;
  section: SectionType;
  status?: string;
  latestEpisodeLabel?: string;
  description?: string;
  episodes: Episode[];
  updatedAt: string;
}

export interface RumbleVideoItem {
  id: string;
  title: string;
  thumbnailUrl: string;
  embedUrl: string;
  watchUrl: string;
  durationSec: number;
}

export interface CommentRecord {
  id: string;
  seriesSlug: string;
  seriesTitle: string;
  episodeLabel: string;
  author: string;
  text: string;
  createdAt: string;
}
