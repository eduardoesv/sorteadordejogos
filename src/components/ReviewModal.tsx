import {
  Calendar,
  Clock,
  Gamepad2,
  Loader2,
  MessageSquarePlus,
  MessageSquareText,
  Pin,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { DrawRecord, GameReview } from '../types';
import {
  formatDateBR,
  formatExpirationDateBR,
  formatHours,
  formatRating,
  formatWeight,
  getReviewStats,
} from '../utils/raffle';

interface ReviewModalProps {
  record: DrawRecord;
  participantNames: string[];
  isUnlocked: boolean;
  onAddReview: (recordId: string, review: GameReview) => Promise<void>;
  onDeleteReview: (recordId: string, reviewId: string) => Promise<void>;
  onClose: () => void;
}

export function ReviewModal({
  record,
  participantNames,
  isUnlocked,
  onAddReview,
  onDeleteReview,
  onClose,
}: ReviewModalProps) {
  const reviews = record.reviews ?? [];
  const stats = getReviewStats(reviews);

  const [showForm, setShowForm] = useState(false);
  const [authorName, setAuthorName] = useState('');
  const [ratingInput, setRatingInput] = useState('');
  const [hoursInput, setHoursInput] = useState('');
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const authorTrim = authorName.trim();
    if (!authorTrim) {
      setError('Informe seu nome.');
      return;
    }

    let parsedRating: number | null = null;
    if (ratingInput.trim() !== '') {
      const n = Number(ratingInput.replace(',', '.'));
      if (!Number.isFinite(n) || n < 0 || n > 10) {
        setError('A nota deve ser um número entre 0 e 10 (ou deixe em branco).');
        return;
      }
      parsedRating = Number(n.toFixed(1));
    }

    let parsedHours: number | null = null;
    if (hoursInput.trim() !== '') {
      const h = Number(hoursInput.replace(',', '.'));
      if (!Number.isFinite(h) || h < 0) {
        setError('Informe um tempo de jogo válido em horas (ou deixe em branco).');
        return;
      }
      parsedHours = Number(h.toFixed(1));
    }

    const commentTrim = comment.trim();
    if (!commentTrim && parsedRating === null && parsedHours === null) {
      setError('Preencha pelo menos um comentário, nota ou tempo de jogo.');
      return;
    }

    setSaving(true);
    try {
      const newReview: GameReview = {
        id: crypto.randomUUID(),
        authorName: authorTrim,
        rating: parsedRating,
        hoursPlayed: parsedHours,
        comment: commentTrim,
        createdAt: new Date().toISOString(),
      };
      await onAddReview(record.id, newReview);
      setAuthorName('');
      setRatingInput('');
      setHoursInput('');
      setComment('');
      setShowForm(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (review: GameReview) => {
    const confirmed = window.confirm(
      `Remover a review de "${review.authorName}"?`
    );
    if (!confirmed) return;
    await onDeleteReview(record.id, review.id);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-amber-500/30 bg-[#10182b] shadow-2xl">
        {/* Top Banner & Game Info */}
        <div className="relative shrink-0 overflow-hidden border-b border-slate-800 bg-slate-950">
          {record.bannerUrl ? (
            <div className="relative h-36 w-full overflow-hidden sm:h-40">
              <img
                src={record.bannerUrl}
                alt={record.gameName}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#10182b] via-[#10182b]/60 to-slate-950/30" />
            </div>
          ) : (
            <div className="flex h-24 w-full items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950 text-slate-600">
              <Gamepad2 className="h-8 w-8" />
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 rounded-lg bg-slate-950/75 p-1.5 text-slate-300 backdrop-blur-sm transition hover:bg-slate-800 hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="relative -mt-12 px-6 pb-5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono-code rounded-md bg-amber-500/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-950">
                Decreto Nº {String(record.decreeNumber).padStart(2, '0')}
              </span>
              {record.isManual && (
                <span className="inline-flex items-center gap-1 rounded-md border border-indigo-300/40 bg-indigo-600/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                  <Pin className="h-2.5 w-2.5" />
                  Manual
                </span>
              )}
              <span className="font-mono-code inline-flex items-center gap-1 rounded-md bg-slate-900/90 px-2 py-0.5 text-[10px] text-slate-300 ring-1 ring-white/10">
                <Calendar className="h-3 w-3 text-amber-400" />
                {formatDateBR(record.drawnAt)} →{' '}
                {formatExpirationDateBR(record.drawnAt, 30)}
              </span>
            </div>

            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-white">
              {record.gameName}
            </h2>
            <p className="mt-0.5 text-xs text-slate-300">
              Indicado por{' '}
              <strong className="text-amber-300">{record.personName}</strong>
              {' • '}
              {record.isManual
                ? 'Escolha manual'
                : `Peso ${formatWeight(record.weightAtDraw)} (${record.chancePercent}% de chance)`}
            </p>

            {/* Summary Metrics */}
            <div className="mt-4 grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                  <Star className="h-3.5 w-3.5 text-amber-400" />
                  Nota Média
                </div>
                <div className="font-mono-code mt-1 text-lg font-extrabold text-amber-300">
                  {stats.avgRating !== null
                    ? `${formatRating(stats.avgRating)}/10`
                    : '—'}
                </div>
                {stats.ratedCount > 0 && (
                  <div className="text-[10px] text-slate-500">
                    {stats.ratedCount}{' '}
                    {stats.ratedCount === 1 ? 'nota' : 'notas'}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                  <Clock className="h-3.5 w-3.5 text-sky-400" />
                  Tempo Médio
                </div>
                <div className="font-mono-code mt-1 text-lg font-extrabold text-sky-300">
                  {stats.avgHours !== null ? formatHours(stats.avgHours) : '—'}
                </div>
                {stats.hoursCount > 0 && (
                  <div className="text-[10px] text-slate-500">
                    {stats.hoursCount}{' '}
                    {stats.hoursCount === 1 ? 'registro' : 'registros'}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                  <MessageSquareText className="h-3.5 w-3.5 text-emerald-400" />
                  Reviews
                </div>
                <div className="font-mono-code mt-1 text-lg font-extrabold text-emerald-300">
                  {stats.count}
                </div>
                <div className="text-[10px] text-slate-500">
                  {stats.count === 1 ? 'avaliação' : 'avaliações'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable Body: Add Review + List */}
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">
              Comentários do Ministério
            </h3>
            {!showForm && (
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-amber-400"
              >
                <MessageSquarePlus className="h-4 w-4" />
                Adicionar Review
              </button>
            )}
          </div>

          {/* Add Review Form */}
          {showForm && (
            <form
              onSubmit={handleSubmit}
              className="space-y-3.5 rounded-2xl border border-amber-500/30 bg-slate-900/75 p-4"
            >
              <div className="grid gap-3 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                    Seu Nome *
                  </label>
                  <input
                    type="text"
                    autoFocus
                    required
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="Quem está avaliando?"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                    Nota (0 a 10)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="10"
                    value={ratingInput}
                    onChange={(e) => setRatingInput(e.target.value)}
                    placeholder="Opcional"
                    className="font-mono-code w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                    Tempo (horas)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={hoursInput}
                    onChange={(e) => setHoursInput(e.target.value)}
                    placeholder="Ex: 12,5"
                    className="font-mono-code w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {participantNames.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Participantes:
                  </span>
                  {participantNames.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setAuthorName(name)}
                      className={`rounded-lg border px-2 py-0.5 text-[11px] font-medium transition ${
                        authorName === name
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                      }`}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              )}

              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  Comentário
                </label>
                <textarea
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="O que você achou do jogo? Valeu a pena?"
                  className="w-full resize-y rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Dica: se deixar a nota em branco, sua review aparece normalmente sem afetar a nota média.
                </p>
              </div>

              {error && (
                <p className="text-xs font-medium text-rose-400">{error}</p>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setError('');
                  }}
                  className="rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {saving ? 'Salvando...' : 'Salvar Review'}
                </button>
              </div>
            </form>
          )}

          {/* Reviews List */}
          {reviews.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 px-5 py-10 text-center">
              <MessageSquareText className="mx-auto h-7 w-7 text-slate-600" />
              <p className="mt-2.5 text-sm font-medium text-slate-400">
                Nenhuma review cadastrada para este jogo ainda.
              </p>
              {!showForm && (
                <p className="mt-1 text-xs text-slate-500">
                  Clique em &ldquo;Adicionar Review&rdquo; acima para registrar sua opinião!
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {reviews.map((review) => (
                <div
                  key={review.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white">
                        {review.authorName}
                      </span>
                      <span className="font-mono-code text-[11px] text-slate-500">
                        {formatDateBR(review.createdAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {review.rating !== null ? (
                        <span className="font-mono-code inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-300 ring-1 ring-amber-500/25">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          {formatRating(review.rating)}/10
                        </span>
                      ) : (
                        <span className="rounded-lg bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-400">
                          Sem nota
                        </span>
                      )}

                      {review.hoursPlayed !== null && (
                        <span className="font-mono-code inline-flex items-center gap-1 rounded-lg bg-sky-500/10 px-2 py-0.5 text-xs font-semibold text-sky-300 ring-1 ring-sky-500/20">
                          <Clock className="h-3 w-3" />
                          {formatHours(review.hoursPlayed)}
                        </span>
                      )}

                      {isUnlocked && (
                        <button
                          type="button"
                          onClick={() => handleDelete(review)}
                          title="Excluir review"
                          className="rounded p-1 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {review.comment && (
                    <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-300">
                      {review.comment}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
