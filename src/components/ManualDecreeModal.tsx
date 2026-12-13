import { Calendar, Check, Loader2, Pin, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { fetchGameDetails } from '../services/gameBanner';
import type {
  ActiveSlotIndex,
  DrawRecord,
  GameMetadata,
  MinistryState,
} from '../types';
import { GameAutocompleteInput } from './GameAutocompleteInput';

interface ManualDecreeModalProps {
  state: MinistryState;
  targetSlot: ActiveSlotIndex;
  onCommitManual: (nextState: MinistryState) => Promise<void>;
  onClose: () => void;
}

function getTodayDateInputValue(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function ManualDecreeModal({
  state,
  targetSlot,
  onCommitManual,
  onClose,
}: ManualDecreeModalProps) {
  const [gameName, setGameName] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [gameMeta, setGameMeta] = useState<GameMetadata | undefined>(undefined);
  const [personName, setPersonName] = useState('');
  const [startDate, setStartDate] = useState(getTodayDateInputValue);
  const [saving, setSaving] = useState(false);

  const uniqueParticipants = Array.from(
    new Set(state.slots.map((s) => s.personName.trim()).filter(Boolean))
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const gameTrim = gameName.trim();
    const personTrim = personName.trim();
    if (!gameTrim || !personTrim || saving) return;

    setSaving(true);
    try {
      let finalBanner = bannerUrl;
      let finalMeta = gameMeta;
      if (!finalBanner || !finalMeta) {
        const fetched = await fetchGameDetails(gameTrim);
        if (!finalBanner && fetched.bannerUrl) finalBanner = fetched.bannerUrl;
        if (!finalMeta && fetched.meta) finalMeta = fetched.meta;
      }

      const nextDecreeNumber =
        state.history.length > 0
          ? Math.max(...state.history.map((h) => h.decreeNumber)) + 1
          : 1;

      // Usa meio-dia local para evitar deslocamento de dia por fuso horario
      const parsedDate = startDate
        ? new Date(`${startDate}T12:00:00`)
        : new Date();
      const drawnAtIso = Number.isNaN(parsedDate.getTime())
        ? new Date().toISOString()
        : parsedDate.toISOString();

      const record: DrawRecord = {
        id: crypto.randomUUID(),
        decreeNumber: nextDecreeNumber,
        gameName: gameTrim,
        ...(finalBanner ? { bannerUrl: finalBanner } : {}),
        ...(finalMeta ? { gameMeta: finalMeta } : {}),
        personName: personTrim,
        slotId: 'manual',
        activeSlotIndex: targetSlot,
        isManual: true,
        drawnAt: drawnAtIso,
        weightAtDraw: 0,
        chancePercent: 0,
        totalEligible: 0,
      };

      const nextActiveIds: [string | null, string | null] = [
        state.activeDecreeIds[0],
        state.activeDecreeIds[1],
      ];
      nextActiveIds[targetSlot] = record.id;

      await onCommitManual({
        ...state,
        history: [record, ...state.history],
        activeDecreeIds: nextActiveIds,
        updatedAt: Date.now(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-indigo-400/30 bg-[#10182b] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-400/30">
              <Pin className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">
                Definir Jogo Manualmente • Vaga {targetSlot + 1}
              </h2>
              <p className="text-xs text-slate-400">
                Ficará sinalizado como escolha manual e não altera os pesos da pauta.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Nome do Jogo
            </label>
            <GameAutocompleteInput
              autoFocus
              value={gameName}
              selectedBannerUrl={bannerUrl}
              placeholder="Digite o jogo e escolha da lista..."
              inputClassName="rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-400"
              onChange={(name, banner, meta) => {
                setGameName(name);
                if (banner !== undefined) {
                  setBannerUrl(banner);
                } else {
                  setBannerUrl('');
                }
                setGameMeta(meta);
              }}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Indicado por
            </label>
            <input
              type="text"
              required
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder="Nome da pessoa (ou Ministério)"
              className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-400"
            />
            {uniqueParticipants.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {uniqueParticipants.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setPersonName(name)}
                    className={`rounded-lg border px-2 py-0.5 text-[11px] font-medium transition ${
                      personName === name
                        ? 'border-indigo-400 bg-indigo-500/20 text-indigo-200'
                        : 'border-slate-700 bg-slate-900/80 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                    }`}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <Calendar className="h-3.5 w-3.5 text-indigo-300" />
              Data de Início (vigência de 30 dias a partir desta data)
            </label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="font-mono-code w-full rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-2.5 text-sm text-white outline-none transition focus:border-indigo-400"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || !gameName.trim() || !personName.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              {saving ? 'Salvando...' : `Confirmar na Vaga ${targetSlot + 1}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
