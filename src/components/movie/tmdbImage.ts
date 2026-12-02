/** Build a TMDB image srcset from a full poster/backdrop URL (…/t/p/w500/abc.jpg). */
export function tmdbSrcSet(url: string | null | undefined, sizes: number[] = [185, 342, 500]): string | undefined {
  if (!url) return undefined;
  const match = url.match(/\/t\/p\/w\d+(\/.+)$/);
  if (!match) return undefined;
  const suffix = match[1];
  return sizes.map((size) => `https://image.tmdb.org/t/p/w${size}${suffix} ${size}w`).join(', ');
}

/** Pick a sized TMDB URL (e.g. w342) from a full URL. */
export function tmdbSized(url: string | null | undefined, width = 342): string | null {
  if (!url) return null;
  return url.replace(/\/t\/p\/w\d+\//, `/t/p/w${width}/`);
}
