export interface GameSuggestion {
  id: string;
  name: string;
  bannerUrl: string | null;
  releasedYear?: string;
  source: 'rawg' | 'steam' | 'wikipedia';
}

interface RawgSearchResponse {
  results?: Array<{
    id: number;
    name: string;
    background_image?: string | null;
    released?: string | null;
  }>;
}

interface CheapSharkGame {
  gameID: string;
  steamAppID: string | null;
  external: string;
  thumb: string;
}

interface WikipediaSearchResponse {
  query?: {
    pages?: Record<
      string,
      {
        pageid?: number;
        index?: number;
        title?: string;
        thumbnail?: {
          source?: string;
        };
      }
    >;
  };
}

const searchCache = new Map<string, GameSuggestion[]>();

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function searchViaServerProxy(query: string): Promise<GameSuggestion[]> {
  try {
    const response = await fetch(`/api/games?q=${encodeURIComponent(query)}`);
    if (!response.ok) return [];
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return [];

    const data = (await response.json()) as { results?: GameSuggestion[] };
    return Array.isArray(data.results) ? data.results : [];
  } catch {
    return [];
  }
}

async function searchRawgDirect(
  query: string,
  apiKey: string
): Promise<GameSuggestion[]> {
  try {
    const url = `https://api.rawg.io/api/games?key=${encodeURIComponent(apiKey)}&search=${encodeURIComponent(query)}&page_size=6`;
    const response = await fetch(url);
    if (!response.ok) return [];

    const data = (await response.json()) as RawgSearchResponse;
    if (!Array.isArray(data.results)) return [];

    return data.results.map((g) => ({
      id: `rawg-${g.id}`,
      name: g.name,
      bannerUrl: g.background_image || null,
      releasedYear: g.released ? g.released.slice(0, 4) : undefined,
      source: 'rawg',
    }));
  } catch {
    return [];
  }
}

async function searchCheapShark(query: string): Promise<GameSuggestion[]> {
  try {
    const url = `https://www.cheapshark.com/api/1.0/games?title=${encodeURIComponent(query)}&limit=10`;
    const response = await fetch(url);
    if (!response.ok) return [];

    const results = (await response.json()) as CheapSharkGame[];
    if (!Array.isArray(results)) return [];

    const seen = new Set<string>();
    const suggestions: GameSuggestion[] = [];

    for (const g of results) {
      const key = normalizeTitle(g.external);
      if (!key || seen.has(key)) continue;
      seen.add(key);

      const bannerUrl = g.steamAppID
        ? `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${g.steamAppID}/header.jpg`
        : g.thumb || null;

      suggestions.push({
        id: `cs-${g.gameID}`,
        name: g.external,
        bannerUrl,
        source: 'steam',
      });

      if (suggestions.length >= 6) break;
    }

    return suggestions;
  } catch {
    return [];
  }
}

async function searchWikipedia(query: string): Promise<GameSuggestion[]> {
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query + ' video game')}&gsrlimit=4&prop=pageimages&piprop=thumbnail&pithumbsize=640&format=json&origin=*`;
    const response = await fetch(url);
    if (!response.ok) return [];

    const data = (await response.json()) as WikipediaSearchResponse;
    const pages = data.query?.pages ? Object.values(data.query.pages) : [];
    pages.sort((a, b) => (a.index ?? 99) - (b.index ?? 99));

    return pages
      .filter((p) => Boolean(p.title && p.thumbnail?.source))
      .map((p) => ({
        id: `wiki-${p.pageid ?? p.title}`,
        name: (p.title ?? '').replace(/\s*\(video game\)$/i, ''),
        bannerUrl: p.thumbnail?.source ?? null,
        source: 'wikipedia' as const,
      }));
  } catch {
    return [];
  }
}

/**
 * Busca sugestões de jogos com banner para o seletor visual (autocomplete).
 * Ordem de prioridade:
 * 1. Proxy serverless da Vercel (/api/games usando RAWG_API_KEY oculta no servidor)
 * 2. VITE_RAWG_API_KEY (apenas para desenvolvimento local via .env.local)
 * 3. Fallback gratuito Steam/CheapShark + Wikipedia
 */
export async function searchGameSuggestions(
  query: string
): Promise<GameSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const cacheKey = normalizeTitle(trimmed);
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  // 1. Proxy serverless na Vercel (chave 100% invisível no navegador)
  const serverResults = await searchViaServerProxy(trimmed);
  if (serverResults.length > 0) {
    searchCache.set(cacheKey, serverResults);
    return serverResults;
  }

  // 2. Chave local (.env.local) durante desenvolvimento
  const localRawgKey = import.meta.env.VITE_RAWG_API_KEY?.trim() || '';
  if (localRawgKey) {
    const rawgResults = await searchRawgDirect(trimmed, localRawgKey);
    if (rawgResults.length > 0) {
      searchCache.set(cacheKey, rawgResults);
      return rawgResults;
    }
  }

  // 3. Fallback gratuito Steam + Wikipedia
  const csResults = await searchCheapShark(trimmed);
  if (csResults.length >= 4) {
    searchCache.set(cacheKey, csResults);
    return csResults;
  }

  const wikiResults = await searchWikipedia(trimmed);
  const seen = new Set(csResults.map((r) => normalizeTitle(r.name)));
  const combined = [...csResults];

  for (const w of wikiResults) {
    const key = normalizeTitle(w.name);
    if (!seen.has(key)) {
      seen.add(key);
      combined.push(w);
    }
    if (combined.length >= 6) break;
  }

  searchCache.set(cacheKey, combined);
  return combined;
}

export async function fetchGameBanner(gameName: string): Promise<string | null> {
  const suggestions = await searchGameSuggestions(gameName);
  const withBanner = suggestions.find((s) => Boolean(s.bannerUrl));
  return withBanner?.bannerUrl ?? null;
}
