import { Gamepad2, Loader2, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  searchGameSuggestions,
  type GameSuggestion,
} from '../services/gameBanner';
import type { GameMetadata } from '../types';
import { PlatformIcons } from './PlatformIcons';

interface GameAutocompleteInputProps {
  value: string;
  selectedBannerUrl?: string;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
  inputClassName?: string;
  onChange: (
    gameName: string,
    bannerUrl?: string,
    meta?: GameMetadata
  ) => void;
}

export function GameAutocompleteInput({
  value,
  selectedBannerUrl,
  placeholder = 'Nome do jogo sugerido',
  autoFocus = false,
  className = '',
  inputClassName = '',
  onChange,
}: GameAutocompleteInputProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<GameSuggestion[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const skipNextFetchRef = useRef(false);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounce de 450ms e minimo de 3 caracteres para economizar requisicoes da RAWG
  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }

    const trimmed = value.trim();
    if (!open || trimmed.length < 3) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    const timer = window.setTimeout(async () => {
      const results = await searchGameSuggestions(trimmed);
      if (!cancelled) {
        setSuggestions(results);
        setLoading(false);
      }
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [value, open]);

  const handleSelect = (item: GameSuggestion) => {
    skipNextFetchRef.current = true;
    onChange(item.name, item.bannerUrl ?? '', item.meta);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <input
          type="text"
          autoFocus={autoFocus}
          value={value}
          onFocus={() => {
            if (value.trim().length >= 3) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
          onChange={(e) => {
            onChange(e.target.value, undefined, undefined);
            setOpen(e.target.value.trim().length >= 3);
          }}
          placeholder={placeholder}
          className={`w-full pr-10 ${inputClassName}`}
        />

        <div className="pointer-events-none absolute right-2.5 flex items-center">
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
          ) : selectedBannerUrl ? (
            <img
              src={selectedBannerUrl}
              alt=""
              className="h-6 w-10 rounded object-cover ring-1 ring-amber-400/50"
            />
          ) : (
            <Search className="h-3.5 w-3.5 text-slate-500" />
          )}
        </div>
      </div>

      {open && (loading || suggestions.length > 0 || value.trim().length >= 3) && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1.5 overflow-hidden rounded-xl border border-amber-500/30 bg-[#0d1527] shadow-2xl">
          {loading ? (
            <div className="flex items-center gap-2 px-3.5 py-3 text-xs text-slate-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
              Buscando jogos e banners...
            </div>
          ) : suggestions.length === 0 ? (
            <div className="px-3.5 py-3 text-xs text-slate-400">
              Nenhum jogo encontrado na busca. Você pode continuar com o nome
              digitado normalmente.
            </div>
          ) : (
            <ul className="max-h-72 divide-y divide-slate-800/80 overflow-y-auto">
              {suggestions.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelect(item);
                    }}
                    className="flex w-full items-center gap-3 px-3 py-2 text-left transition hover:bg-amber-500/10"
                  >
                    <div className="h-11 w-20 shrink-0 overflow-hidden rounded-md bg-slate-900 ring-1 ring-white/10">
                      {item.bannerUrl ? (
                        <img
                          src={item.bannerUrl}
                          alt={item.name}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-slate-600">
                          <Gamepad2 className="h-4 w-4" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold text-white">
                        {item.name}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                        {item.meta?.platforms && item.meta.platforms.length > 0 && (
                          <PlatformIcons
                            platforms={item.meta.platforms}
                            size="xs"
                          />
                        )}
                        {item.releasedYear && (
                          <span className="font-mono-code">
                            {item.releasedYear}
                          </span>
                        )}
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 uppercase tracking-wider text-slate-300">
                          {item.source === 'rawg'
                            ? 'RAWG'
                            : item.source === 'steam'
                              ? 'Steam'
                              : 'Wiki'}
                        </span>
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
