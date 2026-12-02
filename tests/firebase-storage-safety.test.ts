import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { Firestore } from '@google-cloud/firestore';
import { SESSION_COOKIE_NAME } from '../src/server/authSession.ts';
import {
  createFirestoreFlashcardAdapter,
  MAX_FIRESTORE_CARDS_DOC_BYTES,
  mergeFlashcardLists,
  type FlashcardStorageAdapter,
} from '../src/services/flashcardStorage.ts';
import type { FlashcardItem } from '../src/types/polyglot.ts';

function makeCard(id: string, createdAt: number, overrides: Partial<FlashcardItem> = {}): FlashcardItem {
  return {
    id,
    chunkText: `chunk ${id}`,
    language: 'en-US',
    front: `Front ${id}`,
    back: `Back ${id}`,
    nuance: 'Nuance',
    example: 'Example sentence',
    exampleTranslation: 'Frase de exemplo',
    createdAt,
    createdDateKey: '2026-12-02',
    deckName: 'Baralho Principal',
    status: 'new',
    intervalDays: 0,
    repetitions: 0,
    ...overrides,
  };
}

function createMockFirestore(initialDocs: Record<string, unknown>) {
  const docs = new Map<string, unknown>(Object.entries(initialDocs));

  const mockDb = {
    collection(colName: string) {
      return {
        doc(docId: string) {
          const key = `${colName}/${docId}`;
          return {
            _key: key,
            async get() {
              const value = docs.get(key);
              return { exists: value !== undefined, data: () => value };
            },
          };
        },
      };
    },
    async runTransaction<T>(
      fn: (tx: {
        get: (ref: { _key: string }) => Promise<{ exists: boolean; data: () => unknown }>;
        set: (ref: { _key: string }, value: unknown) => void;
      }) => Promise<T>
    ): Promise<T> {
      const tx = {
        async get(ref: { _key: string }) {
          const value = docs.get(ref._key);
          return { exists: value !== undefined, data: () => value };
        },
        set(ref: { _key: string }, value: unknown) {
          docs.set(ref._key, value);
        },
      };
      return fn(tx);
    },
  };

  return { mockDb: mockDb as unknown as Firestore, docs };
}

function createEmptyMemoryFallback(): FlashcardStorageAdapter & {
  cards: Record<string, FlashcardItem[]>;
  replaceUserCards: (userId: string, cards: FlashcardItem[]) => Promise<void>;
} {
  const cards: Record<string, FlashcardItem[]> = {};
  return {
    mode: 'local',
    cards,
    async replaceUserCards(userId: string, next: FlashcardItem[]) {
      cards[userId] = next;
    },
    async listByUser(userId: string) {
      return cards[userId] || [];
    },
    async upsertMany(userId: string, incoming: FlashcardItem[]) {
      cards[userId] = mergeFlashcardLists(cards[userId] || [], incoming);
      return cards[userId];
    },
    async remove(userId: string, cardId: string) {
      const list = cards[userId] || [];
      const next = list.filter((c) => c.id !== cardId);
      cards[userId] = next;
      return next.length !== list.length;
    },
    async clearByUser(userId: string) {
      const count = (cards[userId] || []).length;
      cards[userId] = [];
      return count;
    },
  };
}

test('Firebase storage, rules, and hosting safety boundaries', async () => {
  // 1. Cold-start single-card upsert preserves existing cloud cards even with empty local cache
  const userId = 'google_user_123';
  const existingCloud = [makeCard('c1', 1000), makeCard('c2', 2000)];
  const { mockDb, docs } = createMockFirestore({
    [`mytts_flashcards/${userId}`]: { userId, updatedAt: '2026-12-01T00:00:00.000Z', cards: existingCloud },
  });
  const emptyFallback = createEmptyMemoryFallback();
  const adapter = createFirestoreFlashcardAdapter(mockDb, emptyFallback);

  const afterUpsert = await adapter.upsertMany(userId, [makeCard('c3', 3000)]);
  assert.equal(afterUpsert.length, 3, 'Cold-start single-card upsert must preserve existing cloud cards');
  assert.deepEqual(
    afterUpsert.map((c) => c.id),
    ['c3', 'c2', 'c1']
  );
  const storedDoc = docs.get(`mytts_flashcards/${userId}`) as { cards: FlashcardItem[] };
  assert.equal(storedDoc.cards.length, 3, 'Cloud Firestore doc must contain all 3 cards');
  assert.equal(emptyFallback.cards[userId]?.length, 3, 'Local fallback cache must sync after cloud tx');

  // 2. Transactional remove deletes only target card and keeps remaining cards
  const removed = await adapter.remove(userId, 'c2');
  assert.equal(removed, true);
  const afterRemove = await adapter.listByUser(userId);
  assert.deepEqual(
    afterRemove.map((c) => c.id),
    ['c3', 'c1']
  );

  // 3. Document byte-size guard keeps merged payload under MAX_FIRESTORE_CARDS_DOC_BYTES
  const oversizedIncoming = Array.from({ length: 450 }, (_, idx) =>
    makeCard(`big_${idx}`, 10_000 + idx, {
      front: 'F'.repeat(600),
      back: 'B'.repeat(600),
      nuance: 'N'.repeat(600),
      example: 'E'.repeat(600),
      exampleTranslation: 'T'.repeat(600),
    })
  );
  const bounded = mergeFlashcardLists([], oversizedIncoming, MAX_FIRESTORE_CARDS_DOC_BYTES);
  const serializedBytes = Buffer.byteLength(JSON.stringify(bounded), 'utf8');
  assert.ok(serializedBytes <= MAX_FIRESTORE_CARDS_DOC_BYTES, `Expected <= 900 KB, got ${serializedBytes}`);
  assert.ok(bounded.length > 0 && bounded.length < oversizedIncoming.length);

  // 4. Static security guard on firestore.rules (default-deny, zero open wildcard)
  const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
  assert.match(rulesText, /rules_version\s*=\s*'2'\s*;/);
  assert.match(rulesText, /allow\s+read,\s*write:\s*if\s+false\s*;/);
  assert.doesNotMatch(
    rulesText,
    /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+request\.auth\s*!=\s*null;/
  );
  assert.doesNotMatch(rulesText, /match\s+\/publicData\//);

  // 5. Static security & cache header guard on firebase.json + absence of dead firebase-config.json
  const firebaseJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firebase.json'), 'utf-8')
  ) as {
    firestore?: { database?: string };
    hosting?: {
      headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
      rewrites?: Array<{ source: string }>;
    };
  };
  assert.equal(
    firebaseJson.firestore?.database,
    'mytts',
    'firebase.json must bind to the dedicated named Firestore database mytts (never shared (default))'
  );
  const globalHeaders = firebaseJson.hosting?.headers?.find((h) => h.source === '**')?.headers || [];
  assert.ok(
    globalHeaders.some(
      (h) => h.key === 'Cross-Origin-Opener-Policy' && h.value === 'same-origin-allow-popups'
    ),
    'firebase.json must set Cross-Origin-Opener-Policy: same-origin-allow-popups'
  );
  assert.ok(
    globalHeaders.some((h) => h.key === 'X-Content-Type-Options' && h.value === 'nosniff'),
    'firebase.json must set X-Content-Type-Options: nosniff'
  );
  const rewrites = firebaseJson.hosting?.rewrites || [];
  const apiIdx = rewrites.findIndex((r) => r.source === '/api/**');
  const spaIdx = rewrites.findIndex((r) => r.source === '**');
  assert.ok(apiIdx >= 0 && spaIdx > apiIdx, '/api/** rewrite must precede ** SPA fallback');
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'firebase-config.json')),
    false,
    'Dead firebase-config.json must be removed'
  );
  assert.equal(
    SESSION_COOKIE_NAME,
    '__session',
    'Firebase Hosting rewrites only forward the __session cookie to Cloud Run'
  );
});
