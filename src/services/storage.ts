import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  doc,
  getFirestore,
  onSnapshot,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import type { MinistryState } from '../types';

const LOCAL_STORAGE_KEY = 'ministerio_gameplay_state_v1';
const FIRESTORE_COLLECTION = 'ministry';
const FIRESTORE_DOC_ID = 'state';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

let app: FirebaseApp | null = null;
export let db: Firestore | null = null;

if (isFirebaseConfigured) {
  app = initializeApp(firebaseConfig);
  db = getFirestore(app);
}

export function createInitialState(): MinistryState {
  const defaultPassword =
    import.meta.env.VITE_MINISTRY_PASSWORD?.trim() || 'gameplay';

  return {
    slots: [],
    history: [],
    activeDecreeIds: [null, null],
    settings: {
      ministryName: 'Ministério da Gameplay',
      weightStep: 0.5,
      adminPassword: defaultPassword,
    },
    updatedAt: Date.now(),
  };
}

function normalizeActiveDecreeIds(
  raw: unknown,
  history: MinistryState['history']
): [string | null, string | null] {
  if (Array.isArray(raw) && raw.length === 2) {
    return [
      typeof raw[0] === 'string' ? raw[0] : null,
      typeof raw[1] === 'string' ? raw[1] : null,
    ];
  }
  // Migracao suave para estados salvos antes das 2 vagas explicitas
  return [history[0]?.id ?? null, history[1]?.id ?? null];
}

type StateListener = (state: MinistryState) => void;
const localListeners = new Set<StateListener>();

function loadLocalState(): MinistryState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      const initial = createInitialState();
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<MinistryState>;
    const initial = createInitialState();
    const history = Array.isArray(parsed.history) ? parsed.history : [];
    return {
      slots: Array.isArray(parsed.slots) ? parsed.slots : [],
      history,
      activeDecreeIds: normalizeActiveDecreeIds(parsed.activeDecreeIds, history),
      settings: {
        ...initial.settings,
        ...(parsed.settings ?? {}),
      },
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return createInitialState();
  }
}

export function subscribeMinistryState(
  onUpdate: (state: MinistryState) => void,
  onError?: (err: Error) => void
): () => void {
  if (isFirebaseConfigured && db) {
    const ref = doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID);
    const unsubscribe = onSnapshot(
      ref,
      (snapshot) => {
        if (!snapshot.exists()) {
          const initial = createInitialState();
          setDoc(ref, initial).catch((err) => onError?.(err as Error));
          onUpdate(initial);
          return;
        }
        const data = snapshot.data() as Partial<MinistryState>;
        const initial = createInitialState();
        const history = Array.isArray(data.history) ? data.history : [];
        onUpdate({
          slots: Array.isArray(data.slots) ? data.slots : [],
          history,
          activeDecreeIds: normalizeActiveDecreeIds(data.activeDecreeIds, history),
          settings: {
            ...initial.settings,
            ...(data.settings ?? {}),
          },
          updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now(),
        });
      },
      (err) => {
        onError?.(err);
      }
    );
    return unsubscribe;
  }

  // Fallback local (localStorage) quando Firebase ainda nao foi configurado
  localListeners.add(onUpdate);
  onUpdate(loadLocalState());

  const handleStorage = (event: StorageEvent) => {
    if (event.key === LOCAL_STORAGE_KEY) {
      onUpdate(loadLocalState());
    }
  };
  window.addEventListener('storage', handleStorage);

  return () => {
    localListeners.delete(onUpdate);
    window.removeEventListener('storage', handleStorage);
  };
}

export async function saveMinistryState(state: MinistryState): Promise<void> {
  const payload: MinistryState = {
    ...state,
    updatedAt: Date.now(),
  };

  if (isFirebaseConfigured && db) {
    const ref = doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID);
    await setDoc(ref, payload);
    return;
  }

  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
  localListeners.forEach((listener) => listener(payload));
}
