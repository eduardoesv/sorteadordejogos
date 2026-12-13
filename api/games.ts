// Vercel Serverless Function — mantém a RAWG_API_KEY 100% oculta no servidor
interface RawgApiGame {
  id: number;
  name: string;
  background_image?: string | null;
  released?: string | null;
}

interface RawgApiResponse {
  results?: RawgApiGame[];
}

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
    const results = (data.results ?? []).map((g) => ({
      id: `rawg-${g.id}`,
      name: g.name,
      bannerUrl: g.background_image || null,
      releasedYear: g.released ? g.released.slice(0, 4) : undefined,
      source: 'rawg' as const,
    }));

    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    res.status(200).json({ results, configured: true });
  } catch {
    res.status(200).json({ results: [], configured: true });
  }
}
