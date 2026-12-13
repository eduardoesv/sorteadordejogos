// Vercel Serverless Function — mantém a RAWG_API_KEY 100% oculta no servidor
interface RawgApiGame {
  id: number;
  name: string;
  background_image?: string | null;
  released?: string | null;
  metacritic?: number | null;
  rating?: number | null;
  playtime?: number | null;
  genres?: Array<{ name: string }>;
  parent_platforms?: Array<{ platform: { slug: string } }>;
}

interface RawgApiResponse {
  results?: RawgApiGame[];
}

const ALLOWED_PLATFORMS = new Set([
  'pc',
  'playstation',
  'xbox',
  'nintendo',
  'mac',
  'linux',
  'ios',
  'android',
]);

export default async function handler(req: any, res: any) {
  const query = typeof req.query?.q === 'string' ? req.query.q.trim() : '';
  if (query.length < 2) {
    res.status(200).json({ results: [] });
    return;
  }

  const apiKey = (
    process.env.RAWG_API_KEY ||
    process.env.VITE_RAWG_API_KEY ||
    ''
  ).trim();

  if (!apiKey) {
    res.status(200).json({ results: [], configured: false });
    return;
  }

  try {
    const url = `https://api.rawg.io/api/games?key=${encodeURIComponent(apiKey)}&search=${encodeURIComponent(query)}&page_size=6`;
    const response = await fetch(url);
    if (!response.ok) {
      res.status(200).json({ results: [], configured: true });
      return;
    }

    const data = (await response.json()) as RawgApiResponse;
    const results = (data.results ?? []).map((g) => {
      const platforms = (g.parent_platforms ?? [])
        .map((p) => p.platform?.slug)
        .filter((slug): slug is string =>
          Boolean(slug && ALLOWED_PLATFORMS.has(slug))
        );

      const genres = (g.genres ?? [])
        .map((genre) => genre.name)
        .filter(Boolean)
        .slice(0, 3);

      return {
        id: `rawg-${g.id}`,
        name: g.name,
        bannerUrl: g.background_image || null,
        releasedYear: g.released ? g.released.slice(0, 4) : undefined,
        source: 'rawg' as const,
        meta: {
          platforms,
          genres,
          metacritic: typeof g.metacritic === 'number' ? g.metacritic : null,
          communityRating:
            typeof g.rating === 'number' && g.rating > 0
              ? Number(g.rating.toFixed(1))
              : null,
          estimatedPlaytime:
            typeof g.playtime === 'number' && g.playtime > 0
              ? Math.round(g.playtime)
              : null,
          releasedYear: g.released ? g.released.slice(0, 4) : undefined,
        },
      };
    });

    res.setHeader(
      'Cache-Control',
      's-maxage=86400, stale-while-revalidate=604800'
    );
    res.status(200).json({ results, configured: true });
  } catch {
    res.status(200).json({ results: [], configured: true });
  }
}
