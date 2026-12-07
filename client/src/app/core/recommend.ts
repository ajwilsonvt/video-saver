/* Deterministic "watch next" ranking. Every score is explained by its terms. */
import { Video } from './model';

export interface Suggestion {
  video: Video;
  score: number;
  reasons: string[];
}

const WEIGHTS = { tags: 0.6, provider: 0.25, recency: 0.15 };
const RECENT = 5;

export function jaccard(a: readonly string[], b: readonly string[]): number {
  const left = new Set(a);
  const union = new Set([...a, ...b]);
  return union.size === 0 ? 0 : [...new Set(b)].filter((item) => left.has(item)).length / union.size;
}

export function recommend(videos: readonly Video[]): Suggestion[] {
  const watched = videos
    .filter((video) => video.status === 'watched')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, RECENT);
  const unwatched = videos
    .filter((video) => video.status === 'unwatched')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));

  return unwatched.map((video, index) => {
    let tags = 0;
    let closest: Video | undefined;
    for (const seen of watched) {
      const similarity = jaccard(video.tags, seen.tags);
      if (similarity > tags) {
        tags = similarity;
        closest = seen;
      }
    }
    const provider = watched.length ? watched.filter((v) => v.provider === video.provider).length / watched.length : 0;
    const recency = (index + 1) / unwatched.length;
    const reasons: string[] = [];
    if (closest) {
      const shared = video.tags.filter((tag) => closest.tags.includes(tag)).join(', ');
      reasons.push(`Shares ${shared} with "${closest.title}" (+${(WEIGHTS.tags * tags).toFixed(2)})`);
    }
    if (provider > 0) {
      reasons.push(`Same site as ${Math.round(provider * 100)}% of recent watches (+${(WEIGHTS.provider * provider).toFixed(2)})`);
    }
    reasons.push(`Saved recency (+${(WEIGHTS.recency * recency).toFixed(2)})`);
    const score = WEIGHTS.tags * tags + WEIGHTS.provider * provider + WEIGHTS.recency * recency;
    return { video, score, reasons };
  }).sort((a, b) => b.score - a.score || a.video.id.localeCompare(b.video.id));
}
