import {
  Calendar,
  Check,
  Clock,
  Cloud,
  Dices,
  Edit3,
  Gamepad2,
  HardDrive,
  History,
  Image as ImageIcon,
  Info,
  Landmark,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  LockOpen,
  MessageSquareText,
  Pin,
  Plus,
  RefreshCw,
  Scale,
  Settings,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { DrawModal } from './components/DrawModal';
import { GameAutocompleteInput } from './components/GameAutocompleteInput';
import { ManualDecreeModal } from './components/ManualDecreeModal';
import {
  ActiveGameGenres,
  ActiveGameTopMeta,
  MetacriticBadge,
  PlatformIcons,
} from './components/PlatformIcons';
import { ReviewModal } from './components/ReviewModal';
import { SettingsModal } from './components/SettingsModal';
import { UnlockModal } from './components/UnlockModal';
import { fetchGameDetails } from './services/gameBanner';
import {
  isFirebaseConfigured,
  saveMinistryState,
  subscribeMinistryState,
} from './services/storage';
import type {
  ActiveSlotIndex,
  DrawRecord,
  GameMetadata,
  GameReview,
  MemberSlot,
  MinistrySettings,
  MinistryState,
} from './types';
import {
  formatDateBR,
  formatExpirationDateBR,
  formatHours,
  formatRating,
  formatWeight,
  getDaysRemaining,
  getEligibleSlots,
  getNextDrawDate,
  getReviewStats,
  getSlotChancePercent,
  isSlotEligible,
} from './utils/raffle';

const UNLOCK_SESSION_KEY = 'ministerio_gameplay_unlocked';
const VIEW_MODE_STORAGE_KEY = 'ministerio_gameplay_slots_view';

export function App() {
  const [state, setState] = useState<MinistryState | null>(null);
  const [syncError, setSyncError] = useState('');
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(UNLOCK_SESSION_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [slotsViewMode, setSlotsViewMode] = useState<'list' | 'grid'>(() => {
    try {
      return localStorage.getItem(VIEW_MODE_STORAGE_KEY) === 'grid'
        ? 'grid'
        : 'list';
    } catch {
      return 'list';
    }
  });

  const handleChangeViewMode = (mode: 'list' | 'grid') => {
    setSlotsViewMode(mode);
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
  };

  // Modals
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showDrawModal, setShowDrawModal] = useState(false);
  const [drawTargetSlot, setDrawTargetSlot] = useState<ActiveSlotIndex | null>(
    null
  );
  const [manualTargetSlot, setManualTargetSlot] =
    useState<ActiveSlotIndex | null>(null);
  const [reviewRecordId, setReviewRecordId] = useState<string | null>(null);

  // Add new participant form
  const [newPerson, setNewPerson] = useState('');
  const [newGame, setNewGame] = useState('');
  const [newGameBanner, setNewGameBanner] = useState('');
  const [newGameMeta, setNewGameMeta] = useState<GameMetadata | undefined>(
    undefined
  );
  const [isAdding, setIsAdding] = useState(false);

  // Inline edit state
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [editPerson, setEditPerson] = useState('');
  const [editGame, setEditGame] = useState('');
  const [editWeight, setEditWeight] = useState('');
  const [editBannerUrl, setEditBannerUrl] = useState('');
  const [editGameMeta, setEditGameMeta] = useState<GameMetadata | undefined>(
    undefined
  );
  const [fetchingEditBanner, setFetchingEditBanner] = useState(false);

  // Quick fill empty slot state
  const [fillingSlotId, setFillingSlotId] = useState<string | null>(null);
  const [quickGameName, setQuickGameName] = useState('');
  const [quickGameBanner, setQuickGameBanner] = useState('');
  const [quickGameMeta, setQuickGameMeta] = useState<GameMetadata | undefined>(
    undefined
  );
  const [isQuickFilling, setIsQuickFilling] = useState(false);

  // Evita buscar banner repetidamente para o mesmo jogo ja consultado
  const backfilledKeysRef = useRef<Set<string>>(new Set());
  const stateRef = useRef<MinistryState | null>(null);
  stateRef.current = state;

  useEffect(() => {
    const unsubscribe = subscribeMinistryState(
      (nextState) => {
        setState(nextState);
        setSyncError('');
      },
      (err) => {
        setSyncError(
          `Erro de conexão com o banco online: ${err.message || 'verifique as regras do Firestore.'}`
        );
      }
    );
    return unsubscribe;
  }, []);

  // Preenche automaticamente banners e metadados de jogos ja cadastrados (usando cache)
  useEffect(() => {
    if (!state) return;

    const missingSlots = state.slots.filter(
      (s) =>
        s.gameName.trim().length > 0 &&
        (!s.bannerUrl || !s.gameMeta) &&
        !backfilledKeysRef.current.has(`slot:${s.id}:${s.gameName.trim()}`)
    );
    const activeIdsSet = new Set(state.activeDecreeIds.filter(Boolean));
    const missingHistory = state.history.filter(
      (h) =>
        h.gameName.trim().length > 0 &&
        (!h.bannerUrl || (activeIdsSet.has(h.id) && !h.gameMeta)) &&
        !backfilledKeysRef.current.has(`hist:${h.id}:${h.gameName.trim()}`)
    );

    if (missingSlots.length === 0 && missingHistory.length === 0) return;

    missingSlots.forEach((s) =>
      backfilledKeysRef.current.add(`slot:${s.id}:${s.gameName.trim()}`)
    );
    missingHistory.forEach((h) =>
      backfilledKeysRef.current.add(`hist:${h.id}:${h.gameName.trim()}`)
    );

    let cancelled = false;

    (async () => {
      const slotUpdates = new Map<
        string,
        { bannerUrl?: string; meta?: GameMetadata }
      >();
      const historyUpdates = new Map<
        string,
        { bannerUrl?: string; meta?: GameMetadata }
      >();

      await Promise.all([
        ...missingSlots.map(async (s) => {
          const details = await fetchGameDetails(s.gameName);
          if (details.bannerUrl || details.meta) {
            slotUpdates.set(s.id, {
              bannerUrl: details.bannerUrl ?? undefined,
              meta: details.meta,
            });
          }
        }),
        ...missingHistory.map(async (h) => {
          const details = await fetchGameDetails(h.gameName);
          if (details.bannerUrl || details.meta) {
            historyUpdates.set(h.id, {
              bannerUrl: details.bannerUrl ?? undefined,
              meta: details.meta,
            });
          }
        }),
      ]);

      if (cancelled || (slotUpdates.size === 0 && historyUpdates.size === 0)) {
        return;
      }

      const current = stateRef.current;
      if (!current) return;

      const updated: MinistryState = {
        ...current,
        slots: current.slots.map((s) => {
          const upd = slotUpdates.get(s.id);
          if (!upd) return s;
          return {
            ...s,
            ...(!s.bannerUrl && upd.bannerUrl ? { bannerUrl: upd.bannerUrl } : {}),
            ...(!s.gameMeta && upd.meta ? { gameMeta: upd.meta } : {}),
          };
        }),
        history: current.history.map((h) => {
          const upd = historyUpdates.get(h.id);
          if (!upd) return h;
          return {
            ...h,
            ...(!h.bannerUrl && upd.bannerUrl ? { bannerUrl: upd.bannerUrl } : {}),
            ...(!h.gameMeta && upd.meta ? { gameMeta: upd.meta } : {}),
          };
        }),
      };

      setState(updated);
      saveMinistryState(updated).catch(() => {
        // ignore silent background save error
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [state]);

  const eligibleSlots = useMemo(
    () => (state ? getEligibleSlots(state.slots) : []),
    [state]
  );

  const cooldownSlots = useMemo(
    () => (state ? state.slots.filter((s) => s.weight === 0) : []),
    [state]
  );
  const cooldownCount = cooldownSlots.length;

  const emptySlotCount = useMemo(
    () =>
      state
        ? state.slots.filter((s) => s.gameName.trim().length === 0).length
        : 0,
    [state]
  );

  const activeDecreePair = useMemo<[DrawRecord | null, DrawRecord | null]>(() => {
    if (!state) return [null, null];
    const byId = new Map(state.history.map((h) => [h.id, h]));
    return [
      state.activeDecreeIds[0] ? (byId.get(state.activeDecreeIds[0]) ?? null) : null,
      state.activeDecreeIds[1] ? (byId.get(state.activeDecreeIds[1]) ?? null) : null,
    ];
  }, [state]);

  const activeSlotByRecordId = useMemo(() => {
    const map = new Map<string, ActiveSlotIndex>();
    if (activeDecreePair[0]) map.set(activeDecreePair[0].id, 0);
    if (activeDecreePair[1]) map.set(activeDecreePair[1].id, 1);
    return map;
  }, [activeDecreePair]);

  const nextDrawDateLabel = useMemo(
    () => formatDateBR(getNextDrawDate().toISOString()),
    []
  );

  const handleUnlock = () => {
    setIsUnlocked(true);
    try {
      sessionStorage.setItem(UNLOCK_SESSION_KEY, 'true');
    } catch {
      // ignore
    }
  };

  const handleLock = () => {
    setIsUnlocked(false);
    setEditingSlotId(null);
    setFillingSlotId(null);
    try {
      sessionStorage.removeItem(UNLOCK_SESSION_KEY);
    } catch {
      // ignore
    }
  };

  const persistState = async (next: MinistryState) => {
    setState(next);
    try {
      await saveMinistryState(next);
      setSyncError('');
    } catch (err) {
      setSyncError(
        `Não foi possível salvar: ${(err as Error).message || 'erro desconhecido'}`
      );
    }
  };

  const openDrawModalFor = (target: ActiveSlotIndex | null) => {
    setDrawTargetSlot(target);
    setShowDrawModal(true);
  };

  const handleClearActiveSlot = async (slotIndex: ActiveSlotIndex) => {
    if (!state || !isUnlocked) return;
    const current = activeDecreePair[slotIndex];
    if (!current) return;
    const confirmed = window.confirm(
      `Liberar a Vaga ${slotIndex + 1} (${current.gameName})? O registro continuará salvo no Diário Oficial.`
    );
    if (!confirmed) return;

    const nextIds: [string | null, string | null] = [
      state.activeDecreeIds[0],
      state.activeDecreeIds[1],
    ];
    nextIds[slotIndex] = null;

    await persistState({
      ...state,
      activeDecreeIds: nextIds,
    });
  };

  const handleAddSlot = async (e: FormEvent) => {
    e.preventDefault();
    if (!state || !isUnlocked || isAdding) return;
    const personTrim = newPerson.trim();
    const gameTrim = newGame.trim();
    if (!personTrim) return;

    setIsAdding(true);
    try {
      let bannerUrl: string | null = newGameBanner || null;
      let gameMeta = newGameMeta;
      if (gameTrim && (!bannerUrl || !gameMeta)) {
        const details = await fetchGameDetails(gameTrim);
        if (!bannerUrl && details.bannerUrl) bannerUrl = details.bannerUrl;
        if (!gameMeta && details.meta) gameMeta = details.meta;
      }
      const latest = stateRef.current ?? state;
      const slot: MemberSlot = {
        id: crypto.randomUUID(),
        personName: personTrim,
        gameName: gameTrim,
        ...(bannerUrl ? { bannerUrl } : {}),
        ...(gameMeta ? { gameMeta } : {}),
        weight: 1,
        createdAt: Date.now(),
      };

      await persistState({
        ...latest,
        slots: [...latest.slots, slot],
      });
      setNewPerson('');
      setNewGame('');
      setNewGameBanner('');
      setNewGameMeta(undefined);
    } finally {
      setIsAdding(false);
    }
  };

  const startEditingSlot = (slot: MemberSlot) => {
    setFillingSlotId(null);
    setEditingSlotId(slot.id);
    setEditPerson(slot.personName);
    setEditGame(slot.gameName);
    setEditWeight(String(slot.weight));
    setEditBannerUrl(slot.bannerUrl ?? '');
    setEditGameMeta(slot.gameMeta);
  };

  const handleRefreshEditBanner = async () => {
    const trimmed = editGame.trim();
    if (!trimmed) {
      setEditBannerUrl('');
      setEditGameMeta(undefined);
      return;
    }
    setFetchingEditBanner(true);
    try {
      const details = await fetchGameDetails(trimmed);
      setEditBannerUrl(details.bannerUrl ?? '');
      if (details.meta) setEditGameMeta(details.meta);
    } finally {
      setFetchingEditBanner(false);
    }
  };

  const handleSaveSlotEdit = async (slot: MemberSlot) => {
    if (!state || !isUnlocked) return;
    const personTrim = editPerson.trim();
    if (!personTrim) return;

    const gameTrim = editGame.trim();
    const parsedWeight = Number(editWeight.replace(',', '.'));
    const safeWeight =
      Number.isFinite(parsedWeight) && parsedWeight >= 0
        ? Number(parsedWeight.toFixed(2))
        : 1;

    let finalBanner = editBannerUrl.trim();
    let finalMeta = editGameMeta;
    const gameChanged = gameTrim !== slot.gameName.trim();

    if (!gameTrim) {
      finalBanner = '';
      finalMeta = undefined;
    } else if (
      (gameChanged && finalBanner === (slot.bannerUrl ?? '')) ||
      !finalBanner ||
      !finalMeta
    ) {
      const details = await fetchGameDetails(gameTrim);
      if (gameChanged || !finalBanner) {
        finalBanner = details.bannerUrl ?? finalBanner;
      }
      if (gameChanged || !finalMeta) {
        finalMeta = details.meta ?? finalMeta;
      }
    }

    const latest = stateRef.current ?? state;
    await persistState({
      ...latest,
      slots: latest.slots.map((s) => {
        if (s.id !== slot.id) return s;
        const { bannerUrl: _old, gameMeta: _oldMeta, ...rest } = s;
        return {
          ...rest,
          personName: personTrim,
          gameName: gameTrim,
          weight: safeWeight,
          ...(finalBanner ? { bannerUrl: finalBanner } : {}),
          ...(finalMeta ? { gameMeta: finalMeta } : {}),
        };
      }),
    });
    setEditingSlotId(null);
  };

  const handleQuickFillSubmit = async (e: FormEvent, slotId: string) => {
    e.preventDefault();
    if (!state || !isUnlocked || isQuickFilling) return;
    const trimmed = quickGameName.trim();
    if (!trimmed) return;

    setIsQuickFilling(true);
    try {
      let bannerUrl: string | null = quickGameBanner || null;
      let gameMeta = quickGameMeta;
      if (!bannerUrl || !gameMeta) {
        const details = await fetchGameDetails(trimmed);
        if (!bannerUrl && details.bannerUrl) bannerUrl = details.bannerUrl;
        if (!gameMeta && details.meta) gameMeta = details.meta;
      }
      const latest = stateRef.current ?? state;

      await persistState({
        ...latest,
        slots: latest.slots.map((s) => {
          if (s.id !== slotId) return s;
          const { bannerUrl: _old, gameMeta: _oldMeta, ...rest } = s;
          return {
            ...rest,
            gameName: trimmed,
            ...(bannerUrl ? { bannerUrl } : {}),
            ...(gameMeta ? { gameMeta } : {}),
          };
        }),
      });
      setFillingSlotId(null);
      setQuickGameName('');
      setQuickGameBanner('');
      setQuickGameMeta(undefined);
    } finally {
      setIsQuickFilling(false);
    }
  };

  const handleDeleteSlot = async (slot: MemberSlot) => {
    if (!state || !isUnlocked) return;
    const confirmed = window.confirm(
      `Remover a vaga de "${slot.personName}" da lista?`
    );
    if (!confirmed) return;

    await persistState({
      ...state,
      slots: state.slots.filter((s) => s.id !== slot.id),
    });
  };

  const handleDeleteHistoryItem = async (id: string, gameName: string) => {
    if (!state || !isUnlocked) return;
    const confirmed = window.confirm(
      `Remover "${gameName}" do histórico oficial? (Isso não altera os pesos atuais.)`
    );
    if (!confirmed) return;

    const nextActiveIds: [string | null, string | null] = [
      state.activeDecreeIds[0] === id ? null : state.activeDecreeIds[0],
      state.activeDecreeIds[1] === id ? null : state.activeDecreeIds[1],
    ];

    await persistState({
      ...state,
      history: state.history.filter((h) => h.id !== id),
      activeDecreeIds: nextActiveIds,
    });
  };

  const handleSaveSettings = async (settings: MinistrySettings) => {
    if (!state) return;
    await persistState({
      ...state,
      settings,
    });
  };

  const activeReviewRecord = useMemo(
    () =>
      reviewRecordId && state
        ? (state.history.find((h) => h.id === reviewRecordId) ?? null)
        : null,
    [reviewRecordId, state]
  );

  const participantNames = useMemo(
    () =>
      state
        ? Array.from(
            new Set(state.slots.map((s) => s.personName.trim()).filter(Boolean))
          )
        : [],
    [state]
  );

  const handleAddReview = async (recordId: string, review: GameReview) => {
    const current = stateRef.current ?? state;
    if (!current) return;

    await persistState({
      ...current,
      history: current.history.map((h) =>
        h.id === recordId
          ? { ...h, reviews: [review, ...(h.reviews ?? [])] }
          : h
      ),
    });
  };

  const handleDeleteReview = async (recordId: string, reviewId: string) => {
    const current = stateRef.current ?? state;
    if (!current || !isUnlocked) return;

    await persistState({
      ...current,
      history: current.history.map((h) =>
        h.id === recordId
          ? {
              ...h,
              reviews: (h.reviews ?? []).filter((r) => r.id !== reviewId),
            }
          : h
      ),
    });
  };

  const handleClearAllData = async () => {
    if (!state) return;
    await persistState({
      ...state,
      slots: [],
      history: [],
      activeDecreeIds: [null, null],
    });
  };

  if (!state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090e1a] text-slate-300">
        <div className="flex items-center gap-3">
          <Landmark className="h-6 w-6 animate-pulse text-amber-400" />
          <span className="text-sm font-medium">
            Carregando Ministério da Gameplay...
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-16">
      {/* Top Institutional Bar */}
      <header className="sticky top-0 z-30 border-b border-amber-500/15 bg-[#090e1a]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 shadow-lg shadow-amber-500/20">
              <Landmark className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-white sm:text-lg">
                {state.settings.ministryName}
              </h1>
              <p className="text-[11px] font-medium uppercase tracking-wider text-amber-400/80">
                Sorteios Dias 15 e 30 • Vigência de 30 Dias
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              title={
                isFirebaseConfigured
                  ? 'Sincronizado em tempo real via Firebase Firestore'
                  : 'Salvando localmente neste navegador. Configure o .env.local para sincronizar online via Firebase.'
              }
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold sm:inline-flex ${
                isFirebaseConfigured
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-slate-700 bg-slate-800/80 text-slate-300'
              }`}
            >
              {isFirebaseConfigured ? (
                <>
                  <Cloud className="h-3.5 w-3.5" />
                  Online
                </>
              ) : (
                <>
                  <HardDrive className="h-3.5 w-3.5" />
                  Modo Local
                </>
              )}
            </span>

            {isUnlocked && (
              <button
                type="button"
                onClick={() => setShowSettingsModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-amber-500/40 hover:text-white"
              >
                <Settings className="h-4 w-4 text-amber-400" />
                <span className="hidden sm:inline">Regimento</span>
              </button>
            )}

            {isUnlocked ? (
              <button
                type="button"
                onClick={handleLock}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/25"
              >
                <LockOpen className="h-4 w-4" />
                Modo Ministro
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowUnlockModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-500/25"
              >
                <Lock className="h-4 w-4" />
                Desbloquear
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 pt-6 sm:px-6">
        {syncError && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200">
            {syncError}
          </div>
        )}

        {/* Hero: Decretos Vigentes em largura total com métricas integradas no topo */}
        <section className="relative rounded-2xl border border-amber-500/25 bg-gradient-to-br from-[#121c33] via-[#0e1629] to-[#0b1120] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Trophy className="h-3.5 w-3.5" />
              Decretos Vigentes • 2 Jogos Simultâneos
            </span>

            {/* Métricas horizontais compactas */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1 text-slate-300">
                <span className="font-mono-code font-bold text-emerald-400">
                  {eligibleSlots.length}
                </span>
                <span className="text-[11px] text-slate-400">Elegíveis</span>
              </span>

              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1 text-slate-300">
                <span className="font-mono-code font-bold text-amber-400">
                  {emptySlotCount}
                </span>
                <span className="text-[11px] text-slate-400">Em branco</span>
              </span>

              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1 text-slate-300">
                <span className="font-mono-code font-bold text-sky-400">
                  +{state.settings.weightStep === 0.5 ? '0,5' : '1'}
                </span>
                <span className="text-[11px] text-slate-400">Peso/rodada</span>
              </span>

              {cooldownCount > 0 && (
                <div className="group relative inline-flex">
                  <span
                    tabIndex={0}
                    className="inline-flex cursor-help items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-300 outline-none focus:ring-2 focus:ring-rose-400/40"
                  >
                    <span className="font-mono-code font-bold">
                      {cooldownCount}
                    </span>
                    <span>em recesso</span>
                  </span>

                  <div
                    role="tooltip"
                    className="pointer-events-none invisible absolute left-1/2 top-full z-40 mt-2 w-52 -translate-x-1/2 rounded-xl border border-rose-500/30 bg-[#0d1527]/95 p-3 text-left opacity-0 shadow-2xl backdrop-blur-md transition duration-150 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
                      Fora deste sorteio (Peso 0)
                    </div>
                    <ul className="mt-1.5 space-y-1">
                      {cooldownSlots.map((slot) => (
                        <li
                          key={slot.id}
                          className="flex items-center gap-1.5 text-xs font-medium text-slate-200"
                        >
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />
                          <span className="truncate">{slot.personName}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>

            <span className="font-mono-code inline-flex items-center gap-1.5 text-xs text-slate-400">
              <Clock className="h-3.5 w-3.5 text-amber-400/80" />
              Próximo sorteio: {nextDrawDateLabel}
            </span>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {([0, 1] as ActiveSlotIndex[]).map((slotIndex) => {
              const decree = activeDecreePair[slotIndex];
              const isSlotOne = slotIndex === 0;

              if (!decree) {
                return (
                  <div
                    key={slotIndex}
                    className="flex min-h-[250px] flex-col justify-between rounded-xl border border-dashed border-slate-700 bg-slate-900/40 p-5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-code rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                        Vaga {slotIndex + 1}
                      </span>
                      <span className="text-[11px] text-slate-500">Livre</span>
                    </div>

                    <div className="my-5 text-center">
                      <p className="text-sm font-semibold text-slate-300">
                        Nenhum jogo em vigor
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Sorteie um jogo para ocupar esta vaga por 30 dias.
                      </p>
                    </div>

                    {isUnlocked ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={eligibleSlots.length === 0}
                          onClick={() => openDrawModalFor(slotIndex)}
                          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-3.5 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg shadow-amber-500/15 transition hover:from-amber-400 hover:to-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Dices className="h-4 w-4" />
                          Sortear Vaga {slotIndex + 1}
                        </button>
                        <button
                          type="button"
                          onClick={() => setManualTargetSlot(slotIndex)}
                          title="Definir jogo manualmente sem sortear"
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-3 py-2.5 text-xs font-bold text-indigo-200 transition hover:bg-indigo-500/25"
                        >
                          <Pin className="h-3.5 w-3.5" />
                          Manual
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowUnlockModal(true)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        Desbloquear para sortear
                      </button>
                    )}
                  </div>
                );
              }

              const daysLeft = getDaysRemaining(decree.drawnAt, 30);
              const expiresAt = formatExpirationDateBR(decree.drawnAt, 30);

              return (
                <div
                  key={slotIndex}
                  className={`flex flex-col overflow-hidden rounded-xl border ${
                    isSlotOne
                      ? 'border-amber-400/35 bg-amber-500/[0.06]'
                      : 'border-emerald-500/30 bg-emerald-500/[0.05]'
                  }`}
                >
                  {/* Banner ampliado */}
                  <div className="relative h-40 w-full overflow-hidden bg-slate-900 sm:h-48">
                    {decree.bannerUrl ? (
                      <img
                        src={decree.bannerUrl}
                        alt={decree.gameName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-800 to-slate-900 text-slate-600">
                        <Gamepad2 className="h-9 w-9" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0e1629] via-[#0e1629]/25 to-transparent" />

                    <div className="absolute inset-x-3 top-2.5 flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`font-mono-code rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-sm ${
                            isSlotOne
                              ? 'bg-amber-500/90 text-slate-950'
                              : 'bg-emerald-500/90 text-slate-950'
                          }`}
                        >
                          Vaga {slotIndex + 1} • Decreto Nº{' '}
                          {String(decree.decreeNumber).padStart(2, '0')}
                        </span>

                        {decree.isManual && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-indigo-300/40 bg-indigo-600/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur-sm">
                            <Pin className="h-2.5 w-2.5" />
                            Manual
                          </span>
                        )}
                      </div>

                      <div className="flex items-start gap-1.5">
                        <MetacriticBadge score={decree.gameMeta?.metacritic} />
                        {isUnlocked && (
                          <button
                            type="button"
                            onClick={() => handleClearActiveSlot(slotIndex)}
                            title={`Liberar Vaga ${slotIndex + 1}`}
                            className="rounded-md bg-slate-950/75 p-1.5 text-slate-300 backdrop-blur-sm transition hover:bg-rose-600 hover:text-white"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <span className="font-mono-code absolute bottom-2 right-3 rounded bg-slate-950/75 px-2 py-0.5 text-[10px] font-semibold text-slate-200 backdrop-blur-sm">
                      {daysLeft > 0 ? `${daysLeft}d restantes` : 'Prazo encerrado'}
                    </span>
                  </div>

                  {/* Details */}
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div className="space-y-1.5">
                      {decree.gameMeta?.platforms &&
                        decree.gameMeta.platforms.length > 0 && (
                          <PlatformIcons
                            platforms={decree.gameMeta.platforms}
                            size="sm"
                            className="mb-1"
                          />
                        )}

                      <div className="flex items-center justify-between gap-2">
                        <h3 className="min-w-0 flex-1 truncate text-lg font-extrabold leading-none tracking-tight text-white">
                          {decree.gameName}
                        </h3>
                        <ActiveGameTopMeta meta={decree.gameMeta} />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-slate-300">
                          Indicado por{' '}
                          <strong className="text-amber-300">
                            {decree.personName}
                          </strong>
                        </p>
                        <ActiveGameGenres meta={decree.gameMeta} />
                      </div>

                      <div className="font-mono-code text-[11px] text-slate-400">
                        {formatDateBR(decree.drawnAt)} → {expiresAt}
                      </div>
                    </div>

                    {isUnlocked && (
                      <div className="mt-3.5 flex gap-2">
                        <button
                          type="button"
                          disabled={eligibleSlots.length === 0}
                          onClick={() => openDrawModalFor(slotIndex)}
                          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-md shadow-amber-500/15 transition hover:from-amber-400 hover:to-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Dices className="h-4 w-4" />
                          Sortear Vaga {slotIndex + 1}
                        </button>
                        <button
                          type="button"
                          onClick={() => setManualTargetSlot(slotIndex)}
                          title="Definir jogo manualmente sem sortear"
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-3 py-2 text-xs font-bold text-indigo-200 transition hover:bg-indigo-500/25"
                        >
                          <Pin className="h-3.5 w-3.5" />
                          Manual
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Main Content: Pauta de Jogos (9 cols) + Diário Oficial compacto (3 cols) */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Column: Pauta de Jogos */}
          <section className="space-y-4 lg:col-span-9">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gamepad2 className="h-5 w-5 text-amber-400" />
                <h2 className="text-lg font-bold text-white">
                  Pauta de Jogos ({state.slots.length})
                </h2>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="hidden text-xs text-slate-400 sm:inline">
                  1 vaga por pessoa • sem limite
                </span>
                <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900/90 p-0.5">
                  <button
                    type="button"
                    onClick={() => handleChangeViewMode('list')}
                    title="Visualização em lista"
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      slotsViewMode === 'list'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    Lista
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChangeViewMode('grid')}
                    title="Visualização em grade"
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      slotsViewMode === 'grid'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    Grade
                  </button>
                </div>
              </div>
            </div>

            {/* Add participant form (only when unlocked) */}
            {isUnlocked && (
              <form
                onSubmit={handleAddSlot}
                className="rounded-2xl border border-amber-500/20 bg-[#10182b] p-4"
              >
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
                  <UserPlus className="h-3.5 w-3.5" />
                  Adicionar Participante & Jogo
                </div>
                <div className="grid gap-2.5 sm:grid-cols-12">
                  <input
                    type="text"
                    value={newPerson}
                    onChange={(e) => setNewPerson(e.target.value)}
                    placeholder="Nome da pessoa"
                    required
                    className="rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-amber-400 sm:col-span-4"
                  />
                  <GameAutocompleteInput
                    value={newGame}
                    selectedBannerUrl={newGameBanner}
                    placeholder="Digite o jogo e escolha da lista..."
                    className="sm:col-span-5"
                    inputClassName="rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-amber-400"
                    onChange={(name, banner, meta) => {
                      setNewGame(name);
                      if (banner !== undefined) {
                        setNewGameBanner(banner);
                      } else {
                        setNewGameBanner('');
                      }
                      setNewGameMeta(meta);
                    }}
                  />
                  <button
                    type="submit"
                    disabled={isAdding}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60 sm:col-span-3"
                  >
                    {isAdding ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    {isAdding ? 'Buscando...' : 'Adicionar'}
                  </button>
                </div>
              </form>
            )}

            {/* Slots List */}
            {state.slots.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 px-6 py-12 text-center">
                <Sparkles className="mx-auto h-8 w-8 text-amber-400/70" />
                <h3 className="mt-3 text-base font-bold text-slate-200">
                  A pauta ainda está vazia
                </h3>
                <p className="mt-1 text-sm text-slate-400">
                  {isUnlocked
                    ? 'Use o formulário acima para inscrever o primeiro amigo e seu jogo.'
                    : 'Clique em "Desbloquear" no topo para inscrever os participantes e jogos.'}
                </p>
              </div>
            ) : (
              <div
                className={
                  slotsViewMode === 'grid'
                    ? 'grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4'
                    : 'space-y-3'
                }
              >
                {state.slots.map((slot) => {
                  const eligible = isSlotEligible(slot);
                  const chance = getSlotChancePercent(slot, state.slots);
                  const isEmpty = slot.gameName.trim().length === 0;
                  const isCooldown = slot.weight === 0;
                  const isEditing = editingSlotId === slot.id;
                  const isFilling = fillingSlotId === slot.id;
                  const isGrid = slotsViewMode === 'grid' && !isEditing;

                  return (
                    <div
                      key={slot.id}
                      className={`rounded-2xl border transition ${
                        isEditing && slotsViewMode === 'grid'
                          ? 'col-span-full'
                          : ''
                      } ${isGrid ? 'flex flex-col overflow-hidden' : 'p-4'} ${
                        isEmpty
                          ? 'border-dashed border-amber-500/40 bg-amber-500/[0.04]'
                          : isCooldown
                            ? 'border-slate-800 bg-slate-900/50 opacity-85'
                            : 'border-slate-800 bg-[#10182b]/90 hover:border-slate-700'
                      }`}
                    >
                      {isEditing ? (
                        <div className="space-y-3">
                          <div className="grid gap-2.5 sm:grid-cols-12">
                            <div className="sm:col-span-4">
                              <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                                Pessoa
                              </label>
                              <input
                                type="text"
                                value={editPerson}
                                onChange={(e) => setEditPerson(e.target.value)}
                                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
                              />
                            </div>
                            <div className="sm:col-span-5">
                              <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                                Jogo (vazio = espaço em branco)
                              </label>
                              <GameAutocompleteInput
                                value={editGame}
                                selectedBannerUrl={editBannerUrl}
                                placeholder="Digite para buscar ou deixe em branco"
                                inputClassName="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
                                onChange={(name, banner, meta) => {
                                  setEditGame(name);
                                  if (banner !== undefined) {
                                    setEditBannerUrl(banner);
                                  }
                                  if (meta !== undefined) {
                                    setEditGameMeta(meta);
                                  }
                                }}
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                                Peso
                              </label>
                              <input
                                type="number"
                                step="0.5"
                                min="0"
                                value={editWeight}
                                onChange={(e) => setEditWeight(e.target.value)}
                                className="font-mono-code w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                              <ImageIcon className="h-3 w-3" />
                              URL do Banner (buscado automaticamente ou cole um link)
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="url"
                                value={editBannerUrl}
                                onChange={(e) => setEditBannerUrl(e.target.value)}
                                placeholder="https://..."
                                className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-amber-400"
                              />
                              <button
                                type="button"
                                disabled={fetchingEditBanner || !editGame.trim()}
                                onClick={handleRefreshEditBanner}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
                              >
                                <RefreshCw
                                  className={`h-3.5 w-3.5 ${fetchingEditBanner ? 'animate-spin' : ''}`}
                                />
                                Buscar
                              </button>
                            </div>
                          </div>

                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingSlotId(null)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
                            >
                              <X className="h-3.5 w-3.5" />
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveSlotEdit(slot)}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Salvar
                            </button>
                          </div>
                        </div>
                      ) : isGrid ? (
                        <>
                          {/* Card em modo GRADE */}
                          <div className="relative h-24 w-full overflow-hidden bg-slate-900">
                            {!isEmpty && slot.bannerUrl ? (
                              <img
                                src={slot.bannerUrl}
                                alt={slot.gameName}
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-800/80 to-slate-900 text-slate-600">
                                <Gamepad2 className="h-7 w-7" />
                              </div>
                            )}
                            <div className="absolute inset-0 bg-gradient-to-t from-[#10182b] via-[#10182b]/25 to-transparent" />

                            <div className="absolute inset-x-2.5 top-2 flex items-center justify-between gap-1.5">
                              {isCooldown ? (
                                <span className="rounded-full border border-rose-500/40 bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-300 backdrop-blur-sm">
                                  Recesso (Peso 0)
                                </span>
                              ) : isEmpty ? (
                                <span className="rounded-full border border-amber-500/40 bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-300 backdrop-blur-sm">
                                  Aguardando jogo
                                </span>
                              ) : (
                                <span className="rounded-full border border-emerald-500/40 bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-300 backdrop-blur-sm">
                                  Elegível
                                </span>
                              )}

                              {isUnlocked && (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => startEditingSlot(slot)}
                                    className="rounded-md bg-slate-950/75 p-1.5 text-slate-300 backdrop-blur-sm transition hover:bg-slate-800 hover:text-amber-300"
                                    title="Editar vaga"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSlot(slot)}
                                    className="rounded-md bg-slate-950/75 p-1.5 text-slate-300 backdrop-blur-sm transition hover:bg-rose-600 hover:text-white"
                                    title="Remover vaga"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-1 flex-col justify-between p-3">
                            <div>
                              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                                {slot.personName}
                              </span>

                              {isEmpty ? (
                                isFilling ? (
                                  <form
                                    onSubmit={(e) =>
                                      handleQuickFillSubmit(e, slot.id)
                                    }
                                    className="mt-2 space-y-2"
                                  >
                                    <GameAutocompleteInput
                                      autoFocus
                                      value={quickGameName}
                                      selectedBannerUrl={quickGameBanner}
                                      placeholder={`Buscar jogo de ${slot.personName}...`}
                                      inputClassName="rounded-lg border border-amber-400/50 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none"
                                      onChange={(name, banner, meta) => {
                                        setQuickGameName(name);
                                        if (banner !== undefined) {
                                          setQuickGameBanner(banner);
                                        } else {
                                          setQuickGameBanner('');
                                        }
                                        setQuickGameMeta(meta);
                                      }}
                                    />
                                    <div className="flex gap-1.5">
                                      <button
                                        type="submit"
                                        disabled={isQuickFilling}
                                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                                      >
                                        {isQuickFilling && (
                                          <Loader2 className="h-3 w-3 animate-spin" />
                                        )}
                                        Confirmar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setFillingSlotId(null);
                                          setQuickGameName('');
                                        }}
                                        className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                                      >
                                        Cancelar
                                      </button>
                                    </div>
                                  </form>
                                ) : (
                                  <div className="mt-1.5 space-y-2">
                                    <p className="text-xs italic text-slate-400">
                                      [ Espaço em branco ]
                                    </p>
                                    {isUnlocked && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingSlotId(null);
                                          setFillingSlotId(slot.id);
                                          setQuickGameName('');
                                          setQuickGameBanner('');
                                        }}
                                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-300 transition hover:bg-amber-500/25"
                                      >
                                        <Plus className="h-3.5 w-3.5" />
                                        Preencher jogo
                                      </button>
                                    )}
                                  </div>
                                )
                              ) : (
                                <>
                                  <h3 className="mt-0.5 truncate text-sm font-bold text-white">
                                    {slot.gameName}
                                  </h3>
                                  {slot.gameMeta?.platforms &&
                                    slot.gameMeta.platforms.length > 0 && (
                                      <PlatformIcons
                                        platforms={slot.gameMeta.platforms}
                                        size="xs"
                                        className="mt-1.5"
                                      />
                                    )}
                                </>
                              )}
                            </div>

                            <div className="mt-3">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-mono-code inline-flex items-center gap-1 font-bold text-amber-300">
                                  <Scale className="h-3 w-3 text-amber-400" />
                                  Peso {formatWeight(slot.weight)}
                                </span>
                                <span className="font-mono-code font-semibold text-slate-400">
                                  {eligible ? `${chance.toFixed(1)}%` : '0%'}
                                </span>
                              </div>
                              {eligible && (
                                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-500"
                                    style={{ width: `${Math.max(chance, 2)}%` }}
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        </>
                      ) : (
                        <>
                          {/* Card em modo LISTA */}
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex min-w-0 flex-1 items-start gap-3">
                              {/* Game Banner Thumbnail */}
                              {!isEmpty && (
                                <div className="h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-900 ring-1 ring-white/10 sm:h-16 sm:w-28">
                                  {slot.bannerUrl ? (
                                    <img
                                      src={slot.bannerUrl}
                                      alt={slot.gameName}
                                      loading="lazy"
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <div className="flex h-full w-full items-center justify-center text-slate-600">
                                      <Gamepad2 className="h-5 w-5" />
                                    </div>
                                  )}
                                </div>
                              )}

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                                    {slot.personName}
                                  </span>

                                  {isCooldown && (
                                    <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-300">
                                      Recesso (Peso 0)
                                    </span>
                                  )}
                                  {!isCooldown && isEmpty && (
                                    <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-300">
                                      Aguardando novo jogo
                                    </span>
                                  )}
                                  {eligible && (
                                    <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-300">
                                      Elegível
                                    </span>
                                  )}
                                </div>

                                {isEmpty ? (
                                  isFilling ? (
                                    <form
                                      onSubmit={(e) =>
                                        handleQuickFillSubmit(e, slot.id)
                                      }
                                      className="mt-2 flex flex-wrap gap-2"
                                    >
                                      <GameAutocompleteInput
                                        autoFocus
                                        value={quickGameName}
                                        selectedBannerUrl={quickGameBanner}
                                        placeholder={`Buscar novo jogo de ${slot.personName}...`}
                                        className="min-w-[200px] flex-1"
                                        inputClassName="rounded-lg border border-amber-400/50 bg-slate-900 px-3 py-1.5 text-sm text-white outline-none"
                                        onChange={(name, banner, meta) => {
                                          setQuickGameName(name);
                                          if (banner !== undefined) {
                                            setQuickGameBanner(banner);
                                          } else {
                                            setQuickGameBanner('');
                                          }
                                          setQuickGameMeta(meta);
                                        }}
                                      />
                                      <button
                                        type="submit"
                                        disabled={isQuickFilling}
                                        className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                                      >
                                        {isQuickFilling && (
                                          <Loader2 className="h-3 w-3 animate-spin" />
                                        )}
                                        Confirmar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setFillingSlotId(null);
                                          setQuickGameName('');
                                        }}
                                        className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                                      >
                                        Cancelar
                                      </button>
                                    </form>
                                  ) : (
                                    <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                                      <span className="text-sm italic text-slate-400">
                                        [ Espaço em branco — preencher com novo jogo ]
                                      </span>
                                      {isUnlocked && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingSlotId(null);
                                            setFillingSlotId(slot.id);
                                            setQuickGameName('');
                                            setQuickGameBanner('');
                                          }}
                                          className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-300 transition hover:bg-amber-500/25"
                                        >
                                          <Plus className="h-3.5 w-3.5" />
                                          Preencher jogo
                                        </button>
                                      )}
                                    </div>
                                  )
                                ) : (
                                  <div className="mt-1 flex flex-wrap items-center gap-2.5">
                                    <h3 className="truncate text-base font-bold text-white">
                                      {slot.gameName}
                                    </h3>
                                    {slot.gameMeta?.platforms &&
                                      slot.gameMeta.platforms.length > 0 && (
                                        <PlatformIcons
                                          platforms={slot.gameMeta.platforms}
                                          size="xs"
                                        />
                                      )}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Weight & Actions */}
                            <div className="flex items-center gap-2">
                              <div className="text-right">
                                <div className="font-mono-code inline-flex items-center gap-1 rounded-lg bg-slate-800/90 px-2.5 py-1 text-xs font-bold text-amber-300">
                                  <Scale className="h-3 w-3 text-amber-400" />
                                  Peso {formatWeight(slot.weight)}
                                </div>
                                <div className="font-mono-code mt-1 text-[11px] font-semibold text-slate-400">
                                  {eligible
                                    ? `${chance.toFixed(1)}% de chance`
                                    : '0% neste sorteio'}
                                </div>
                              </div>

                              {isUnlocked && (
                                <div className="flex items-center gap-1 pl-1">
                                  <button
                                    type="button"
                                    onClick={() => startEditingSlot(slot)}
                                    className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-amber-300"
                                    title="Editar vaga"
                                  >
                                    <Edit3 className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSlot(slot)}
                                    className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-400"
                                    title="Remover vaga"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Probability progress bar */}
                          {eligible && (
                            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-500"
                                style={{
                                  width: `${Math.max(chance, 2)}%`,
                                }}
                              />
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Compact Rules Legend */}
            <div className="flex items-start gap-3 rounded-2xl border border-slate-800/90 bg-slate-900/40 p-4 text-xs text-slate-400">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div className="space-y-1">
                <p className="font-semibold text-slate-200">
                  Regimento de Pesos do Ministério
                </p>
                <p>
                  Cada vaga começa com <strong className="text-slate-200">peso 1</strong>.
                  A cada sorteio em que o jogo não vence, o peso aumenta em{' '}
                  <strong className="text-amber-300">
                    +{state.settings.weightStep === 0.5 ? '0,5' : '1'}
                  </strong>
                  . Quando sorteado, o jogo sai da lista deixando um espaço em
                  branco e o participante fica com{' '}
                  <strong className="text-rose-300">peso 0</strong> no sorteio
                  seguinte (sem vitórias consecutivas). Depois desse recesso, o
                  peso pula para <strong className="text-emerald-300">1</strong>{' '}
                  e volta a crescer normalmente.
                </p>
              </div>
            </div>
          </section>

          {/* Right Column: Diário Oficial compacto (3 cols) */}
          <section className="space-y-3 lg:col-span-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="h-5 w-5 text-amber-400" />
                <h2 className="text-base font-bold text-white">
                  Diário Oficial ({state.history.length})
                </h2>
              </div>
              <span className="text-[11px] text-slate-400">Histórico</span>
            </div>

            {state.history.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-[#10182b]/60 px-5 py-8 text-center">
                <Calendar className="mx-auto h-6 w-6 text-slate-600" />
                <p className="mt-2 text-xs font-medium text-slate-400">
                  Nenhum sorteio registrado ainda.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {state.history.map((item) => {
                  const activeIdx = activeSlotByRecordId.get(item.id);
                  const reviewStats = getReviewStats(item.reviews);
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-800 bg-[#10182b]/90 p-3 transition hover:border-slate-700"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="font-mono-code shrink-0 rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 ring-1 ring-amber-500/20">
                            Decreto Nº {String(item.decreeNumber).padStart(2, '0')}
                          </span>
                          {activeIdx !== undefined && (
                            <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-300">
                              Vaga {activeIdx + 1}
                            </span>
                          )}
                          {item.isManual && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-indigo-400/35 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-indigo-300">
                              <Pin className="h-2.5 w-2.5" />
                              Manual
                            </span>
                          )}
                        </div>

                        {isUnlocked && (
                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteHistoryItem(item.id, item.gameName)
                            }
                            className="shrink-0 rounded p-1 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-400"
                            title="Remover do histórico"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2.5">
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          {item.bannerUrl && (
                            <img
                              src={item.bannerUrl}
                              alt={item.gameName}
                              loading="lazy"
                              className="h-10 w-18 shrink-0 rounded-md object-cover ring-1 ring-white/10"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <h3 className="truncate text-sm font-bold text-white">
                              {item.gameName}
                            </h3>
                            <p className="truncate text-[11px] text-slate-400">
                              Por{' '}
                              <strong className="text-slate-200">
                                {item.personName}
                              </strong>
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setReviewRecordId(item.id)}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-bold text-amber-300 transition hover:bg-amber-500/20"
                        >
                          <MessageSquareText className="h-3.5 w-3.5" />
                          <span>
                            Reviews
                            {reviewStats.count > 0
                              ? ` (${reviewStats.count})`
                              : ''}
                          </span>
                        </button>
                      </div>

                      {(reviewStats.avgRating !== null ||
                        reviewStats.avgHours !== null) && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                          {reviewStats.avgRating !== null && (
                            <span className="font-mono-code inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 font-bold text-amber-300">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                              {formatRating(reviewStats.avgRating)}/10
                            </span>
                          )}
                          {reviewStats.avgHours !== null && (
                            <span className="font-mono-code inline-flex items-center gap-1 rounded-md bg-sky-500/10 px-2 py-0.5 font-semibold text-sky-300">
                              <Clock className="h-3 w-3" />
                              Média {formatHours(reviewStats.avgHours)}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2 text-[11px]">
                        <span className="font-mono-code inline-flex items-center gap-1 whitespace-nowrap text-slate-400">
                          <Calendar className="h-3 w-3 shrink-0 text-amber-400/70" />
                          {formatDateBR(item.drawnAt)} →{' '}
                          {formatExpirationDateBR(item.drawnAt, 30)}
                        </span>
                        <span className="font-mono-code whitespace-nowrap text-[10px] text-slate-500">
                          {item.isManual
                            ? 'Escolha manual'
                            : `Peso ${formatWeight(item.weightAtDraw)} (${item.chancePercent}%)`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Modals */}
      {showUnlockModal && (
        <UnlockModal
          expectedPassword={state.settings.adminPassword}
          isLocalMode={!isFirebaseConfigured}
          onUnlock={handleUnlock}
          onClose={() => setShowUnlockModal(false)}
        />
      )}

      {showSettingsModal && isUnlocked && (
        <SettingsModal
          state={state}
          onSaveSettings={handleSaveSettings}
          onImportState={persistState}
          onClearAllData={handleClearAllData}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {showDrawModal && isUnlocked && (
        <DrawModal
          state={state}
          initialTargetSlot={drawTargetSlot}
          onCommitDraw={persistState}
          onClose={() => {
            setShowDrawModal(false);
            setDrawTargetSlot(null);
          }}
        />
      )}

      {manualTargetSlot !== null && isUnlocked && (
        <ManualDecreeModal
          state={state}
          targetSlot={manualTargetSlot}
          onCommitManual={persistState}
          onClose={() => setManualTargetSlot(null)}
        />
      )}

      {activeReviewRecord && (
        <ReviewModal
          record={activeReviewRecord}
          participantNames={participantNames}
          isUnlocked={isUnlocked}
          onAddReview={handleAddReview}
          onDeleteReview={handleDeleteReview}
          onClose={() => setReviewRecordId(null)}
        />
      )}
    </div>
  );
}

export default App;
