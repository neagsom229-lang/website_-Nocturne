function parseIsoDuration(value) {
  if (typeof value !== 'string') return null;
  const m = value.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return null;
  const h = Number(m[1] || 0);
  const min = Number(m[2] || 0);
  const sec = Number(m[3] || 0);
  const total = h * 3600 + min * 60 + sec;
  return Number.isFinite(total) && total > 0 ? total : 0;
}

function clampMaxResults(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 24;
  return Math.max(1, Math.min(50, Math.floor(n)));
}

export async function searchYouTubeVideos(
  query,
  fetchImplOrOptions = fetch,
  apiKeyMaybe = process.env.YOUTUBE_API_KEY,
) {
  const options = typeof fetchImplOrOptions === 'function'
    ? { fetchImpl: fetchImplOrOptions, apiKey: apiKeyMaybe }
    : (fetchImplOrOptions || {});
  const fetchImpl = options.fetchImpl || fetch;
  const apiKey = options.apiKey ?? process.env.YOUTUBE_API_KEY;
  const maxResults = clampMaxResults(options.maxResults ?? process.env.YOUTUBE_MAX_RESULTS ?? 24);
  const pageToken = typeof options.pageToken === 'string' && options.pageToken ? options.pageToken : undefined;

  if (!apiKey) {
    throw new Error('youtube_not_configured');
  }

  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  const params = {
    part: 'snippet',
    type: 'video',
    maxResults: String(maxResults),
    q: query,
    key: apiKey,
    safeSearch: 'moderate',
    videoEmbeddable: 'true',
  };
  if (pageToken) params.pageToken = pageToken;
  url.search = new URLSearchParams(params);

  const response = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) {
    throw new Error(`YouTube API returned status ${response.status}`);
  }
  const data = await response.json();
  if (!Array.isArray(data?.items)) return [];

  const baseItems = data.items.flatMap((item) => {
    const videoId = item.id?.videoId ?? item.id;
    const snippet = item.snippet;
    if (typeof videoId !== 'string' || !videoId) return [];
    return [{
      id: String(videoId),
      title: snippet?.title ?? 'YouTube Video',
      subtitle: snippet?.channelTitle ?? 'YouTube',
      channelId: snippet?.channelId ?? null,
      thumbnail_url: snippet?.thumbnails?.high?.url ?? snippet?.thumbnails?.medium?.url ?? snippet?.thumbnails?.default?.url ?? null,
      media_type: 'video',
      source: 'youtube',
      stream_url: `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`,
      external_url: `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`,
      duration_seconds: null,
      view_count: null,
      release_year: snippet?.publishedAt ? new Date(snippet.publishedAt).getFullYear() : null,
      published_at: snippet?.publishedAt ?? null,
      rating: null,
      description: snippet?.description ?? null,
    }];
  });

  // Enrich with duration/views for better storage + UI. Best-effort (search still works if this fails).
  const ids = baseItems.map((i) => i.id).filter(Boolean);
  if (ids.length === 0) return baseItems;

  try {
    const detailsUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
    detailsUrl.search = new URLSearchParams({
      part: 'contentDetails,statistics',
      id: ids.join(','),
      key: apiKey,
    });
    const detailsRes = await fetchImpl(detailsUrl, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (!detailsRes.ok) return baseItems;
    const detailsData = await detailsRes.json();
    const byId = new Map();
    for (const item of (Array.isArray(detailsData?.items) ? detailsData.items : [])) {
      if (item?.id) byId.set(String(item.id), item);
    }
    return baseItems.map((item) => {
      const d = byId.get(item.id);
      const duration = parseIsoDuration(d?.contentDetails?.duration);
      const views = Number(d?.statistics?.viewCount);
      return {
        ...item,
        duration_seconds: duration ?? item.duration_seconds,
        view_count: Number.isFinite(views) ? views : null,
        // use view count as a popularity signal for existing sort=popular behavior
        rating: Number.isFinite(views) ? views : item.rating,
      };
    });
  } catch {
    return baseItems;
  }
}
