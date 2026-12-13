export type WeightStep = 0.5 | 1;

export type ActiveSlotIndex = 0 | 1;

export type PlatformSlug =
  | 'pc'
  | 'playstation'
  | 'xbox'
  | 'nintendo'
  | 'mac'
  | 'linux'
  | 'ios'
  | 'android';

export interface GameMetadata {
  platforms?: PlatformSlug[];
  genres?: string[];
  metacritic?: number | null;
  communityRating?: number | null; // 0 a 5 da comunidade RAWG
  estimatedPlaytime?: number | null; // horas medias (RAWG)
  releasedYear?: string;
}

export interface MemberSlot {
  id: string;
  personName: string;
  gameName: string; // vazio ("") quando sorteado e aguardando novo jogo
  bannerUrl?: string; // banner automatico do jogo (Steam / CheapShark / Wikipedia)
  gameMeta?: GameMetadata;
  weight: number; // inicia em 1; vira 0 apos sorteio; pula para 1 no sorteio seguinte; cresce +weightStep
  createdAt: number;
}

export interface GameReview {
  id: string;
  authorName: string;
  rating: number | null; // 0 a 10; null quando deixada em branco (nao entra na media)
  hoursPlayed: number | null; // em horas; null quando deixado em branco
  comment: string;
  createdAt: string; // ISO string
}

export interface DrawRecord {
  id: string;
  decreeNumber: number;
  gameName: string;
  bannerUrl?: string;
  gameMeta?: GameMetadata;
  personName: string;
  slotId: string;
  activeSlotIndex?: ActiveSlotIndex; // qual das 2 vagas em vigor recebeu este sorteio (0 ou 1)
  isManual?: boolean; // true quando o jogo foi definido manualmente em vez de sorteado
  drawnAt: string; // ISO string
  weightAtDraw: number;
  chancePercent: number;
  totalEligible: number;
  reviews?: GameReview[];
}

export interface MinistrySettings {
  ministryName: string;
  weightStep: WeightStep;
  adminPassword: string;
}

export interface MinistryState {
  slots: MemberSlot[];
  history: DrawRecord[];
  activeDecreeIds: [string | null, string | null]; // IDs dos 2 decretos em vigor (Vaga 1 e Vaga 2)
  settings: MinistrySettings;
  updatedAt: number;
}
