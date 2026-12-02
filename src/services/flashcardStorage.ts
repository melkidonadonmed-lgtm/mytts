/**
 * Persistência Dual de Flashcards (Firestore mytts_flashcards em southamerica-east1 + Fallback Local .data/flashcards.json).
 * Isolado por userId com transações atômicas na nuvem e teto defensivo (<= 500 cards e <= 900 KB/doc).
 */
import fs from 'fs';
import path from 'path';
import { Firestore } from '@google-cloud/firestore';
import type { FlashcardItem } from '../types/polyglot.ts';
import { toLocalCalendarDateKey } from '../utils/flashcardOrganizer.ts';

export interface FlashcardStorageAdapter {
  readonly mode: 'firestore' | 'local';
  listByUser(userId: string): Promise<FlashcardItem[]>;
  upsertMany(userId: string, cards: FlashcardItem[]): Promise<FlashcardItem[]>;
  remove(userId: string, cardId: string): Promise<boolean>;
  clearByUser(userId: string): Promise<number>;
}

const DATA_DIR = path.join(process.cwd(), '.data');
const LOCAL_FLASHCARDS_FILE = path.join(DATA_DIR, 'flashcards.json');
export const MAX_FLASHCARDS_PER_USER = 500;
export const MAX_FIRESTORE_CARDS_DOC_BYTES = 900 * 1024;

function sanitizeFlashcardItem(raw: Partial<FlashcardItem>, fallbackIndex = 0): FlashcardItem | null {
  const front = String(raw.front || raw.chunkText || '').trim().slice(0, 600);
  const back = String(raw.back || '').trim().slice(0, 600);
  if (!front || !back) return null;

  const validStatuses = new Set(['new', 'learning', 'review', 'mastered']);
  const status =
    typeof raw.status === 'string' && validStatuses.has(raw.status)
      ? (raw.status as FlashcardItem['status'])
      : 'new';

  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
      ? raw.createdAt
      : Date.now();
  const rawDateKey = typeof raw.createdDateKey === 'string' ? raw.createdDateKey.trim() : '';
  const createdDateKey = /^\d{4}-\d{2}-\d{2}$/.test(rawDateKey)
    ? rawDateKey
    : toLocalCalendarDateKey(createdAt);

  return {
    id: String(raw.id || `fc_${Date.now()}_${fallbackIndex}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80),
    chunkText: String(raw.chunkText || front).trim().slice(0, 600),
    language: String(raw.language || 'en-US').trim().slice(0, 16),
    front,
    back,
    nuance: String(raw.nuance || '').trim().slice(0, 600),
    pronunciation: raw.pronunciation ? String(raw.pronunciation).trim().slice(0, 300) : undefined,
    example: String(raw.example || '').trim().slice(0, 600),
    exampleTranslation: String(raw.exampleTranslation || '').trim().slice(0, 600),
    createdAt,
    createdDateKey,
    deckName: raw.deckName ? String(raw.deckName).trim().slice(0, 80) : 'Baralho Principal',
    status,
    nextReviewAt: typeof raw.nextReviewAt === 'number' ? raw.nextReviewAt : undefined,
    intervalDays: typeof raw.intervalDays === 'number' ? raw.intervalDays : 0,
    repetitions: typeof raw.repetitions === 'number' ? raw.repetitions : 0,
    lastReviewedAt: typeof raw.lastReviewedAt === 'number' ? raw.lastReviewedAt : undefined,
    voiceId: raw.voiceId ? String(raw.voiceId).trim().slice(0, 32) : undefined,
  };
}

export function mergeFlashcardLists(
  existing: FlashcardItem[],
  incoming: FlashcardItem[],
  maxBytes = MAX_FIRESTORE_CARDS_DOC_BYTES
): FlashcardItem[] {
  const byId = new Map<string, FlashcardItem>();
  for (const item of existing) {
    if (item && typeof item.id === 'string' && item.id) {
      byId.set(item.id, item);
    }
  }

  incoming.forEach((rawCard, idx) => {
    const clean = sanitizeFlashcardItem(rawCard, idx);
    if (clean) {
      byId.set(clean.id, clean);
    }
  });

  const sorted = Array.from(byId.values())
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, MAX_FLASHCARDS_PER_USER);

  const bounded: FlashcardItem[] = [];
  let bytesUsed = 256;
  for (const card of sorted) {
    const cardBytes = Buffer.byteLength(JSON.stringify(card), 'utf8') + 2;
    if (bounded.length > 0 && bytesUsed + cardBytes > maxBytes) {
      break;
    }
    bounded.push(card);
    bytesUsed += cardBytes;
  }
  return bounded;
}

class LocalFlashcardAdapter implements FlashcardStorageAdapter {
  readonly mode = 'local' as const;

  private ensureDir(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
    } catch {
      // fallback silencioso
    }
  }

  private readAll(): Record<string, FlashcardItem[]> {
    try {
      this.ensureDir();
      if (!fs.existsSync(LOCAL_FLASHCARDS_FILE)) {
        return {};
      }
      const raw = fs.readFileSync(LOCAL_FLASHCARDS_FILE, 'utf-8');
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, FlashcardItem[]>;
      }
      return {};
    } catch {
      return {};
    }
  }

  private writeAll(store: Record<string, FlashcardItem[]>): void {
    try {
      this.ensureDir();
      fs.writeFileSync(LOCAL_FLASHCARDS_FILE, JSON.stringify(store, null, 2), 'utf-8');
    } catch {
      // fallback silencioso
    }
  }

  async replaceUserCards(userId: string, cards: FlashcardItem[]): Promise<void> {
    const store = this.readAll();
    store[userId] = cards;
    this.writeAll(store);
  }

  async listByUser(userId: string): Promise<FlashcardItem[]> {
    const store = this.readAll();
    const list = Array.isArray(store[userId]) ? store[userId] : [];
    return [...list].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  async upsertMany(userId: string, cards: FlashcardItem[]): Promise<FlashcardItem[]> {
    const store = this.readAll();
    const existing = Array.isArray(store[userId]) ? store[userId] : [];
    const merged = mergeFlashcardLists(existing, cards);
    store[userId] = merged;
    this.writeAll(store);
    return merged;
  }

  async remove(userId: string, cardId: string): Promise<boolean> {
    const store = this.readAll();
    const list = Array.isArray(store[userId]) ? store[userId] : [];
    const next = list.filter((c) => c.id !== cardId);
    if (next.length === list.length) return false;
    store[userId] = next;
    this.writeAll(store);
    return true;
  }

  async clearByUser(userId: string): Promise<number> {
    const store = this.readAll();
    const prevCount = Array.isArray(store[userId]) ? store[userId].length : 0;
    store[userId] = [];
    this.writeAll(store);
    return prevCount;
  }
}

type FlashcardFallbackStore = FlashcardStorageAdapter & {
  replaceUserCards?: (userId: string, cards: FlashcardItem[]) => Promise<void>;
};

class FirestoreFlashcardAdapter implements FlashcardStorageAdapter {
  readonly mode = 'firestore' as const;
  private db: Firestore;
  private collectionName = 'mytts_flashcards';
  private fallback: FlashcardFallbackStore;

  constructor(db: Firestore, fallback: FlashcardFallbackStore = new LocalFlashcardAdapter()) {
    this.db = db;
    this.fallback = fallback;
  }

  private docId(userId: string): string {
    return userId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  }

  private async syncFallbackCache(userId: string, cards: FlashcardItem[]): Promise<void> {
    try {
      if (this.fallback.replaceUserCards) {
        await this.fallback.replaceUserCards(userId, cards);
      }
    } catch {
      // local cache sync is best-effort on stateless containers
    }
  }

  async listByUser(userId: string): Promise<FlashcardItem[]> {
    try {
      const snap = await this.db.collection(this.collectionName).doc(this.docId(userId)).get();
      if (!snap.exists) {
        return this.fallback.listByUser(userId);
      }
      const data = snap.data() as { cards?: FlashcardItem[] } | undefined;
      if (data && Array.isArray(data.cards)) {
        return [...data.cards].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      }
      return [];
    } catch {
      return this.fallback.listByUser(userId);
    }
  }

  async upsertMany(userId: string, cards: FlashcardItem[]): Promise<FlashcardItem[]> {
    const docRef = this.db.collection(this.collectionName).doc(this.docId(userId));
    try {
      const merged = await this.db.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        const data = snap.exists ? (snap.data() as { cards?: FlashcardItem[] } | undefined) : undefined;
        const existing = data && Array.isArray(data.cards) ? data.cards : [];
        const next = mergeFlashcardLists(existing, cards);
        tx.set(docRef, { userId, updatedAt: new Date().toISOString(), cards: next });
        return next;
      });
      await this.syncFallbackCache(userId, merged);
      return merged;
    } catch {
      return this.fallback.upsertMany(userId, cards);
    }
  }

  async remove(userId: string, cardId: string): Promise<boolean> {
    const docRef = this.db.collection(this.collectionName).doc(this.docId(userId));
    try {
      const result = await this.db.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        const data = snap.exists ? (snap.data() as { cards?: FlashcardItem[] } | undefined) : undefined;
        const existing = data && Array.isArray(data.cards) ? data.cards : [];
        const next = existing.filter((c) => c.id !== cardId);
        if (next.length === existing.length) {
          return { removed: false, next: existing };
        }
        tx.set(docRef, { userId, updatedAt: new Date().toISOString(), cards: next });
        return { removed: true, next };
      });
      if (result.removed) {
        await this.syncFallbackCache(userId, result.next);
      }
      return result.removed;
    } catch {
      return this.fallback.remove(userId, cardId);
    }
  }

  async clearByUser(userId: string): Promise<number> {
    const docRef = this.db.collection(this.collectionName).doc(this.docId(userId));
    try {
      const clearedCount = await this.db.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        const data = snap.exists ? (snap.data() as { cards?: FlashcardItem[] } | undefined) : undefined;
        const existing = data && Array.isArray(data.cards) ? data.cards : [];
        tx.set(docRef, { userId, updatedAt: new Date().toISOString(), cards: [] });
        return existing.length;
      });
      await this.syncFallbackCache(userId, []);
      return clearedCount;
    } catch {
      return this.fallback.clearByUser(userId);
    }
  }
}

export function createFirestoreFlashcardAdapter(
  db: Firestore,
  fallback?: FlashcardFallbackStore
): FlashcardStorageAdapter {
  return new FirestoreFlashcardAdapter(db, fallback);
}

let cachedFlashcardAdapter: FlashcardStorageAdapter | null = null;

export function getFlashcardStorage(): FlashcardStorageAdapter {
  if (cachedFlashcardAdapter) return cachedFlashcardAdapter;

  const isCloudRun = Boolean(process.env.K_SERVICE);
  const hasExplicitCreds = Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.USE_FIRESTORE === 'true');
  const projectId = process.env.GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || 'agent-md-506215';

  if ((isCloudRun || hasExplicitCreds) && projectId) {
    try {
      const db = new Firestore({
        projectId,
        databaseId: process.env.FIRESTORE_DATABASE_ID || 'mytts',
      });
      cachedFlashcardAdapter = new FirestoreFlashcardAdapter(db);
      return cachedFlashcardAdapter;
    } catch {
      cachedFlashcardAdapter = new LocalFlashcardAdapter();
      return cachedFlashcardAdapter;
    }
  }

  cachedFlashcardAdapter = new LocalFlashcardAdapter();
  return cachedFlashcardAdapter;
}
