import type {
  ActiveSlotIndex,
  DrawRecord,
  GameReview,
  MemberSlot,
  MinistryState,
  WeightStep,
} from '../types';

export function isSlotEligible(slot: MemberSlot): boolean {
  return slot.gameName.trim().length > 0 && slot.weight > 0;
}

export function getEligibleSlots(slots: MemberSlot[]): MemberSlot[] {
  return slots.filter(isSlotEligible);
}

export function getTotalEligibleWeight(slots: MemberSlot[]): number {
  return getEligibleSlots(slots).reduce((acc, s) => acc + s.weight, 0);
}

export function getSlotChancePercent(slot: MemberSlot, slots: MemberSlot[]): number {
  if (!isSlotEligible(slot)) return 0;
  const total = getTotalEligibleWeight(slots);
  if (total <= 0) return 0;
  return (slot.weight / total) * 100;
}

/**
 * Seleciona um vencedor ponderado pelo peso atual de cada vaga elegível.
 */
export function pickWeightedWinner(eligibleSlots: MemberSlot[]): MemberSlot {
  const totalWeight = eligibleSlots.reduce((sum, s) => sum + s.weight, 0);
  let random = Math.random() * totalWeight;

  for (const slot of eligibleSlots) {
    random -= slot.weight;
    if (random <= 0) {
      return slot;
    }
  }
  return eligibleSlots[eligibleSlots.length - 1];
}

function normalizeGameName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

/**
 * Aplica as regras oficiais do Ministério após escolher um vencedor:
 * - Vencedor: jogo sai da lista (fica espaço em branco) e peso vai para 0.
 * - Outras pessoas que também indicaram o mesmo jogo sorteado: jogo sai da lista
 *   para escolherem outro, MAS não entram em recesso (peso segue a regra normal).
 * - Quem estava com peso 0 (recesso do sorteio anterior): peso pula para 1.
 * - Demais elegíveis (tinham jogo e peso > 0, mas não foram sorteados): peso aumenta em +weightStep.
 * - Quem estava com vaga vazia e peso > 0: mantém o peso atual (não ganha bônus sem jogo).
 */
export function applyDrawResult(
  state: MinistryState,
  winnerId: string,
  targetActiveSlot: ActiveSlotIndex,
  drawnAtDate: Date = new Date()
): { nextState: MinistryState; record: DrawRecord; clearedDuplicateNames: string[] } {
  const eligible = getEligibleSlots(state.slots);
  const winner = eligible.find((s) => s.id === winnerId);
  if (!winner) {
    throw new Error('Vencedor inválido ou inelegível para o sorteio.');
  }

  const normalizedWinnerGame = normalizeGameName(winner.gameName);
  const clearedDuplicateNames: string[] = [];

  const totalWeight = eligible.reduce((sum, s) => sum + s.weight, 0);
  const chancePercent = totalWeight > 0 ? (winner.weight / totalWeight) * 100 : 0;
  const step: WeightStep = state.settings.weightStep;

  const nextDecreeNumber =
    state.history.length > 0
      ? Math.max(...state.history.map((h) => h.decreeNumber)) + 1
      : 1;

  const record: DrawRecord = {
    id: crypto.randomUUID(),
    decreeNumber: nextDecreeNumber,
    gameName: winner.gameName.trim(),
    ...(winner.bannerUrl ? { bannerUrl: winner.bannerUrl } : {}),
    ...(winner.gameMeta ? { gameMeta: winner.gameMeta } : {}),
    personName: winner.personName.trim(),
    slotId: winner.id,
    activeSlotIndex: targetActiveSlot,
    drawnAt: drawnAtDate.toISOString(),
    weightAtDraw: winner.weight,
    chancePercent: Number(chancePercent.toFixed(1)),
    totalEligible: eligible.length,
  };

  const nextSlots: MemberSlot[] = state.slots.map((slot) => {
    // 1. Vencedor: jogo sai da lista (espaço em branco) e peso vira 0
    if (slot.id === winner.id) {
      const { bannerUrl: _removed, gameMeta: _removedMeta, ...rest } = slot;
      return {
        ...rest,
        gameName: '',
        weight: 0,
      };
    }

    const hadSameGame =
      slot.gameName.trim().length > 0 &&
      normalizeGameName(slot.gameName) === normalizedWinnerGame;

    let nextWeight = slot.weight;
    if (slot.weight === 0) {
      nextWeight = 1;
    } else if (slot.gameName.trim().length > 0 && slot.weight > 0) {
      nextWeight = Number((slot.weight + step).toFixed(2));
    }

    if (hadSameGame) {
      clearedDuplicateNames.push(slot.personName);
      const { bannerUrl: _removed, gameMeta: _removedMeta, ...rest } = slot;
      return {
        ...rest,
        gameName: '',
        weight: nextWeight,
      };
    }

    return {
      ...slot,
      weight: nextWeight,
    };
  });

  const nextActiveDecreeIds: [string | null, string | null] = [
    state.activeDecreeIds[0],
    state.activeDecreeIds[1],
  ];
  nextActiveDecreeIds[targetActiveSlot] = record.id;

  const nextState: MinistryState = {
    ...state,
    slots: nextSlots,
    history: [record, ...state.history],
    activeDecreeIds: nextActiveDecreeIds,
    updatedAt: Date.now(),
  };

  return { nextState, record, clearedDuplicateNames };
}

export function formatWeight(weight: number): string {
  return weight.toLocaleString('pt-BR', {
    minimumFractionDigits: Number.isInteger(weight) ? 0 : 1,
    maximumFractionDigits: 2,
  });
}

export function formatDateBR(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function addDays(isoDate: string, days: number): Date {
  const date = new Date(isoDate);
  const result = new Date(date.getTime());
  result.setDate(result.getDate() + days);
  return result;
}

export function formatExpirationDateBR(isoDate: string, durationDays = 30): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return addDays(isoDate, durationDays).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function getDaysRemaining(isoDate: string, durationDays = 30): number {
  const end = addDays(isoDate, durationDays);
  const now = new Date();
  const diffMs = end.getTime() - now.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Calcula a próxima data oficial de sorteio (todo dia 15 e 30).
 * Em fevereiro, usa o último dia do mês no lugar do dia 30.
 */
export function getNextDrawDate(fromDate: Date = new Date()): Date {
  const year = fromDate.getFullYear();
  const month = fromDate.getMonth();
  const day = fromDate.getDate();

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const secondDrawDay = Math.min(30, daysInMonth);

  if (day <= 15) {
    return new Date(year, month, 15);
  }
  if (day <= secondDrawDay) {
    return new Date(year, month, secondDrawDay);
  }
  return new Date(year, month + 1, 15);
}

export interface ReviewStats {
  count: number;
  avgRating: number | null;
  ratedCount: number;
  avgHours: number | null;
  hoursCount: number;
}

export function getReviewStats(reviews?: GameReview[]): ReviewStats {
  const list = Array.isArray(reviews) ? reviews : [];
  const rated = list.filter(
    (r) => typeof r.rating === 'number' && Number.isFinite(r.rating)
  );
  const withHours = list.filter(
    (r) => typeof r.hoursPlayed === 'number' && Number.isFinite(r.hoursPlayed)
  );

  const avgRating =
    rated.length > 0
      ? rated.reduce((sum, r) => sum + (r.rating as number), 0) / rated.length
      : null;

  const avgHours =
    withHours.length > 0
      ? withHours.reduce((sum, r) => sum + (r.hoursPlayed as number), 0) /
        withHours.length
      : null;

  return {
    count: list.length,
    avgRating,
    ratedCount: rated.length,
    avgHours,
    hoursCount: withHours.length,
  };
}

export function formatRating(rating: number): string {
  return rating.toLocaleString('pt-BR', {
    minimumFractionDigits: Number.isInteger(rating) ? 0 : 1,
    maximumFractionDigits: 1,
  });
}

export function formatHours(hours: number): string {
  return `${hours.toLocaleString('pt-BR', {
    minimumFractionDigits: Number.isInteger(hours) ? 0 : 1,
    maximumFractionDigits: 1,
  })}h`;
}
