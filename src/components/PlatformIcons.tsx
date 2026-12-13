import { Clock, Star } from 'lucide-react';
import type { GameMetadata, PlatformSlug } from '../types';

const PLATFORM_LABELS: Record<PlatformSlug, string> = {
  pc: 'PC (Windows)',
  playstation: 'PlayStation',
  xbox: 'Xbox',
  nintendo: 'Nintendo',
  mac: 'macOS',
  linux: 'Linux',
  ios: 'iOS',
  android: 'Android',
};

function PlatformSvg({
  slug,
  className = 'h-3.5 w-3.5',
}: {
  slug: PlatformSlug;
  className?: string;
}) {
  switch (slug) {
    case 'pc':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M2 3.5 10.5 2.3v8.8H2V3.5Zm9.5-1.4L22 0.7v10.4H11.5V2.1ZM2 12.6h8.5v8.8L2 20.2v-7.6Zm9.5 0H22v10.4l-10.5-1.5v-8.9Z" />
        </svg>
      );
    case 'playstation':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M9.5 3v16.4l3.2 1.1V7.6c0-.7.3-1.1.9-.9.7.2.9.8.9 1.6v4.6c2.6 1.3 4.6.4 4.6-2.8 0-3-1.4-4.7-4.8-5.9L9.5 3ZM3.2 17.6c-1.5.6-1.8 1.9-.2 2.5 1.8.6 4.1.5 5.6-.1v-2l-2.4.8c-.6.2-1.1.1-1.2-.2-.1-.3.2-.6.8-.8l2.8-1V14.7l-5.4 2.9Zm11.3-.3v2l5.7-2c1.6-.6 1.9-1.8.3-2.4-1.5-.6-3.7-.5-5.6.1l-.4.1v2l2.6-.9c.6-.2 1.1-.1 1.2.2.1.3-.2.6-.9.8l-2.9 1.1Z" />
        </svg>
      );
    case 'xbox':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-4.9 3.6c1.5-.9 3.2-1.4 4.9-1.4 1.7 0 3.4.5 4.9 1.4-1.6.9-3.3 2.1-4.9 3.5-1.6-1.4-3.3-2.6-4.9-3.5Zm-2.5 2.5c1.7 1.3 3.5 3.1 5 5.1-1.8 2.1-3.3 4.3-4.1 6.1A8.1 8.1 0 0 1 4.6 8.1Zm14.8 0a8.1 8.1 0 0 1-.9 11.2c-.8-1.8-2.3-4-4.1-6.1 1.5-2 3.3-3.8 5-5.1ZM12 14.5c1.8 1.8 3.2 3.8 3.9 5.3a8.2 8.2 0 0 1-7.8 0c.7-1.5 2.1-3.5 3.9-5.3Z" />
        </svg>
      );
    case 'nintendo':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M10.5 3H7a4 4 0 0 0-4 4v10a4 4 0 0 0 4 4h3.5V3Zm-3 6.2a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4ZM17 3h-3.5v18H17a4 4 0 0 0 4-4V7a4 4 0 0 0-4-4Zm-.5 12.2a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4Z" />
        </svg>
      );
    case 'mac':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M16.4 12.7c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.7-1.3-.1-2.5.8-3.2.8-.7 0-1.7-.8-2.8-.7-1.4 0-2.8.8-3.5 2.1-1.5 2.6-.4 6.5 1.1 8.6.7 1 1.6 2.2 2.7 2.1 1.1 0 1.5-.7 2.8-.7 1.3 0 1.7.7 2.8.7 1.2 0 1.9-1 2.6-2 .8-1.2 1.2-2.4 1.2-2.4-.1 0-2.5-1-2.5-3.6ZM14.3 6.4c.6-.7 1-1.7.9-2.7-.9 0-1.9.6-2.5 1.3-.5.6-1 1.6-.9 2.6 1 .1 2-.5 2.5-1.2Z" />
        </svg>
      );
    case 'linux':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2c-2.6 0-4.2 1.9-4.2 4.6 0 1.4.4 2.4.4 3.2-1.5 1.6-2.7 4-2.7 6.3 0 2.1 1.1 3.7 2.8 4.4.4.7 1.4 1.2 2.7 1.2h2c1.3 0 2.3-.5 2.7-1.2 1.7-.7 2.8-2.3 2.8-4.4 0-2.3-1.2-4.7-2.7-6.3 0-.8.4-1.8.4-3.2C16.2 3.9 14.6 2 12 2Zm-1.5 4.3a.8.8 0 1 1 0 1.6.8.8 0 0 1 0-1.6Zm3 0a.8.8 0 1 1 0 1.6.8.8 0 0 1 0-1.6ZM12 9.4c1 0 1.9.5 1.9 1s-.9.9-1.9.9-1.9-.4-1.9-.9.9-1 1.9-1Z" />
        </svg>
      );
    case 'ios':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M7.5 2h9A2.5 2.5 0 0 1 19 4.5v15a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 19.5v-15A2.5 2.5 0 0 1 7.5 2Zm0 2a.5.5 0 0 0-.5.5v13h10v-13a.5.5 0 0 0-.5-.5h-9ZM12 20.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" />
        </svg>
      );
    case 'android':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M17.6 9.5 19.4 6.4a.5.5 0 1 0-.9-.5l-1.8 3.2a8.4 8.4 0 0 0-9.4 0L5.5 5.9a.5.5 0 1 0-.9.5l1.8 3.1A7.6 7.6 0 0 0 3 16h18a7.6 7.6 0 0 0-3.4-6.5ZM8.5 13.5a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm7 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" />
        </svg>
      );
  }
}

interface PlatformIconsProps {
  platforms?: PlatformSlug[];
  size?: 'xs' | 'sm';
  className?: string;
}

export function PlatformIcons({
  platforms,
  size = 'sm',
  className = '',
}: PlatformIconsProps) {
  if (!platforms || platforms.length === 0) return null;

  const iconClass = size === 'xs' ? 'h-3 w-3' : 'h-3.5 w-3.5';

  return (
    <div
      className={`inline-flex flex-wrap items-center gap-1.5 text-slate-300 ${className}`}
    >
      {platforms.map((slug) => (
        <span
          key={slug}
          title={PLATFORM_LABELS[slug] ?? slug}
          className="inline-flex items-center justify-center opacity-85 transition hover:text-white hover:opacity-100"
        >
          <PlatformSvg slug={slug} className={iconClass} />
        </span>
      ))}
    </div>
  );
}

export function MetacriticBadge({ score }: { score?: number | null }) {
  if (score == null) return null;

  const colorClass =
    score >= 75
      ? 'border-emerald-400/70 bg-emerald-500/90 text-slate-950'
      : score >= 50
        ? 'border-amber-300/70 bg-amber-400/90 text-slate-950'
        : 'border-rose-400/70 bg-rose-500/90 text-white';

  return (
    <div
      title={`Nota Metacritic: ${score}`}
      className={`flex h-10 min-w-[2.5rem] flex-col items-center justify-center rounded-lg border px-1.5 shadow-lg backdrop-blur-sm ${colorClass}`}
    >
      <span className="text-[8px] font-extrabold uppercase leading-none tracking-wider opacity-80">
        MC
      </span>
      <span className="font-mono-code text-sm font-black leading-tight">
        {score}
      </span>
    </div>
  );
}

interface ActiveGameMetaProps {
  meta?: GameMetadata;
  align?: 'left' | 'right';
}

export function ActiveGameMeta({ meta, align = 'right' }: ActiveGameMetaProps) {
  if (!meta) return null;

  const hasAny =
    (meta.platforms && meta.platforms.length > 0) ||
    (meta.genres && meta.genres.length > 0) ||
    meta.communityRating != null ||
    meta.estimatedPlaytime != null ||
    Boolean(meta.releasedYear);

  if (!hasAny) return null;

  const alignClass = align === 'right' ? 'sm:items-end sm:justify-end' : '';
  const justifyClass = align === 'right' ? 'sm:justify-end' : '';

  return (
    <div className={`flex flex-col gap-2 ${alignClass}`}>
      <div className={`flex flex-wrap items-center gap-2 text-[11px] ${justifyClass}`}>
        {meta.platforms && meta.platforms.length > 0 && (
          <PlatformIcons platforms={meta.platforms} size="sm" />
        )}

        {meta.releasedYear && (
          <span className="font-mono-code rounded-md bg-slate-800/90 px-2 py-0.5 text-[11px] font-semibold text-slate-200 ring-1 ring-white/5">
            {meta.releasedYear}
          </span>
        )}

        {meta.communityRating != null && (
          <span
            title="Nota média da comunidade RAWG (0 a 5)"
            className="font-mono-code inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300 ring-1 ring-amber-500/20"
          >
            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
            {meta.communityRating.toFixed(1)}/5
          </span>
        )}

        {meta.estimatedPlaytime != null && (
          <span
            title="Tempo médio estimado (RAWG)"
            className="font-mono-code inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-300 ring-1 ring-sky-500/20"
          >
            <Clock className="h-3 w-3" />~{meta.estimatedPlaytime}h
          </span>
        )}
      </div>

      {meta.genres && meta.genres.length > 0 && (
        <div className={`flex flex-wrap gap-1.5 ${justifyClass}`}>
          {meta.genres.map((genre) => (
            <span
              key={genre}
              className="rounded-md border border-slate-700/80 bg-slate-800/75 px-2 py-0.5 text-[10px] font-medium text-slate-300"
            >
              {genre}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
