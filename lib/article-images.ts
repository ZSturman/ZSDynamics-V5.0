/**
 * The compressed copy of a synced article image. `optimize_article_images` in
 * lib/sync_articles.py writes one beside every PNG and JPEG, and the portfolio
 * validation fails if one is missing. Anything else is returned unchanged.
 */
export function articleImageSrc(src: string): string {
  return src.startsWith("/articles/") ? src.replace(/\.(?:png|jpe?g)$/i, "-optimized.webp") : src;
}
