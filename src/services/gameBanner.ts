import { doc, getDoc, setDoc } from 'firebase/firestore';
import type { GameMetadata, PlatformSlug } from '../types';
import { db, isFirebaseConfigured } from './storage';

export interface GameSuggestion {
  id: string;
  name: string;
  bannerUrl: string | null;
  releasedYear?: string;
  source: 'rawg' | 'steam' | 'wikipedia';
  meta?: GameMetadata;
}

interface RawgSearchResponse {
  results?: Array<{
    id: number;
    name: string;
    background_image?: string | null;
    released?: string | null;
    metacritic?: number | null;
    rating?: number | null;
    playtime?: number | null;
    genres?: Array<{ name: string }>;
    parent_platforms?: Array<{ platform: { slug: string } }>;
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

const ALLOWED_PLATFORMS = new Set<PlatformSlug>([
  'pc',
  'playstation',
  'xbox',
  'nintendo',
  'mac',
  'linux',
  'ios',
  'android',
]);

const GAME_CACHE_COLLECTION = 'gameCache';
const LOCAL_CACHE_KEY = 'game_search_cache_v2';
const LOCAL_CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 dias

const memoryCache = new Map<string, GameSuggestion[]>();

function normalizeQuery(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toDocId(normalized: string): string {
  return normalized.replace(/\s+/g, '_').slice(0, 100);
}

function readLocalCache(key: string): GameSuggestion[] | null {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<
      string,
      { results: GameSuggestion[]; savedAt: number }
    >;
    const entry = map[key];
    if (!entry) return null;
    if (Date.now() - entry.savedAt > LOCAL_CACHE_TTL_MS) return null;
    return Array.isArray(entry.results) ? entry.results : null;
  } catch {
    return null;
  }
}

function writeLocalCache(key: string, results: GameSuggestion[]): void {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    const map = raw
      ? (JSON.parse(raw) as Record<
          string,
          { results: GameSuggestion[]; savedAt: number }
        >)
      : {};
    map[key] = { results, savedAt: Date.now() };

    const keys = Object.keys(map);
    if (keys.length > 120) {
      keys
        .sort((a, b) => (map[a]?.savedAt ?? 0) - (map[b]?.savedAt ?? 0))
        .slice(0, keys.length - 120)
        .forEach((oldKey) => delete map[oldKey]);
    }
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

async function readFirestoreCache(key: string): Promise<GameSuggestion[] | null> {
  if (!isFirebaseConfigured || !db) return null;
  try {
    const ref = doc(db, GAME_CACHE_COLLECTION, toDocId(key));
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data() as { results?: GameSuggestion[] };
    return Array.isArray(data.results) && data.results.length > 0
      ? data.results
      : null;
  } catch {
    return null;
  }
}

async function writeFirestoreCache(
  key: string,
  results: GameSuggestion[]
): Promise<void> {
  if (!isFirebaseConfigured || !db || results.length === 0) return;
  try {
    const sanitized = JSON.parse(JSON.stringify(results)) as GameSuggestion[];
    const ref = doc(db, GAME_CACHE_COLLECTION, toDocId(key));
    await setDoc(ref, {
      query: key,
      results: sanitized,
      updatedAt: Date.now(),
    });
  } catch {
    // falha silenciosa se regras do Firestore ainda nao liberaram gameCache
  }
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

    return data.results.map((g) => {
      const platforms = (g.parent_platforms ?? [])
        .map((p) => p.platform?.slug as PlatformSlug)
        .filter((slug) => Boolean(slug && ALLOWED_PLATFORMS.has(slug)));

      const genres = (g.genres ?? [])
        .map((genre) => genre.name)
        .filter(Boolean)
        .slice(0, 3);

      const releasedYear = g.released ? g.released.slice(0, 4) : undefined;

      return {
        id: `rawg-${g.id}`,
        name: g.name,
        bannerUrl: g.background_image || null,
        releasedYear,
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
          releasedYear,
        },
      };
    });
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
      const key = normalizeQuery(g.external);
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
        meta: { platforms: ['pc'] },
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
 * Busca jogos com banner e metadados usando cache em 3 camadas para economizar RAWG:
 * 1. Memória + localStorage
 * 2. Cache compartilhado no Firestore (coleção gameCache — 0 requisições na RAWG)
 * 3. API RAWG (/api/games na Vercel ou VITE_RAWG_API_KEY local) + salva no cache
 * 4. Fallback gratuito Steam + Wikipedia
 */
export async function searchGameSuggestions(
  query: string
): Promise<GameSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const cacheKey = normalizeQuery(trimmed);
  if (!cacheKey) return [];

  const mem = memoryCache.get(cacheKey);
  if (mem) return mem;

  const local = readLocalCache(cacheKey);
  if (local && local.length > 0) {
    memoryCache.set(cacheKey, local);
    return local;
  }

  const remote = await readFirestoreCache(cacheKey);
  if (remote && remote.length > 0) {
    memoryCache.set(cacheKey, remote);
    writeLocalCache(cacheKey, remote);
    return remote;
  }

  const serverResults = await searchViaServerProxy(trimmed);
  if (serverResults.length > 0) {
    memoryCache.set(cacheKey, serverResults);
    writeLocalCache(cacheKey, serverResults);
    void writeFirestoreCache(cacheKey, serverResults);
    return serverResults;
  }

  const localRawgKey = import.meta.env.VITE_RAWG_API_KEY?.trim() || '';
  if (localRawgKey) {
    const rawgResults = await searchRawgDirect(trimmed, localRawgKey);
    if (rawgResults.length > 0) {
      memoryCache.set(cacheKey, rawgResults);
      writeLocalCache(cacheKey, rawgResults);
      void writeFirestoreCache(cacheKey, rawgResults);
      return rawgResults;
    }
  }

  const csResults = await searchCheapShark(trimmed);
  if (csResults.length >= 4) {
    memoryCache.set(cacheKey, csResults);
    writeLocalCache(cacheKey, csResults);
    return csResults;
  }

  const wikiResults = await searchWikipedia(trimmed);
  const seen = new Set(csResults.map((r) => normalizeQuery(r.name)));
  const combined = [...csResults];

  for (const w of wikiResults) {
    const key = normalizeQuery(w.name);
    if (!seen.has(key)) {
      seen.add(key);
      combined.push(w);
    }
    if (combined.length >= 6) break;
  }

  if (combined.length > 0) {
    memoryCache.set(cacheKey, combined);
    writeLocalCache(cacheKey, combined);
  }
  return combined;
}

export async function fetchGameDetails(
  gameName: string
): Promise<{ bannerUrl: string | null; meta?: GameMetadata }> {
  const suggestions = await searchGameSuggestions(gameName);
  const best = suggestions.find((s) => Boolean(s.bannerUrl)) ?? suggestions[0];
  return {
    bannerUrl: best?.bannerUrl ?? null,
    meta: best?.meta,
  };
}

export async function fetchGameBanner(gameName: string): Promise<string | null> {
  const { bannerUrl } = await fetchGameDetails(gameName);
  return bannerUrl;
}
