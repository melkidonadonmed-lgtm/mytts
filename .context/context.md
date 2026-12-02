# CONTEXT.md — Authoritative Project State (`mytts`)

> **Last Updated:** 2026-12-02 | **Status:** `ACTIVE` | **Archive:** [`.context/changelog_archive.md`](changelog_archive.md)

Canonical project state document. Repository delta rules live in [`AGENTS.md`](../AGENTS.md), functional and API contracts in [`.context/spec.md`](spec.md), architecture and Mermaid diagrams in [`docs/architecture.md`](../docs/architecture.md), and visual tokens in [`DESIGN.md`](../DESIGN.md).

## 1. Identity and Purpose

**MyTTS Studio** is a neural voice workstation (TTS synthesis, dual-speaker debates, smart batch and live dictation, FastChunks lexical training, trilingual Polyglot Chat, real-time Gemini Live voice agent, and SRS Flashcards) powered by the `src/server/modelRegistry.ts` SSOT (`gemini-3.5-flash-lite`, `gemini-4-hydrogen`, `gemini-3.5-transcribe`, `gemini-3.8-flash-tts`, `gemini-3.8-flash-lite-tts`, `gemini-3.8-live`, `gemini-3.5-transcribe-live`), client-side Web Audio API processing, and server-side FFmpeg audio mixing.

## 2. Active Architecture & Boundaries

- **Zero-Trust Hybrid Auth (`src/server/authSession.ts`, `src/services/authService.ts`):** Google OAuth 2.0 GSI (`POST /api/auth/google`) verified server-side via `google-auth-library` (`verifyIdToken`, fail-closed `401`) issuing an HMAC-SHA256 signed `HttpOnly` `__session` cookie (preserved across Firebase Hosting CDN rewrites; `GET /api/auth/me`, `POST /api/auth/logout`), plus isolated guest `usr_*` fallback (spoofed `X-User-Id: google_*` headers rejected with `401`). Real-time `/ws/live` connections require single-use HMAC tickets issued by `POST /api/live/ticket`.
- **Dual Persistence & Cloud Deployment (`agent-md-506215` / `southamerica-east1`):** Cloud Run (`mytts`, deployed via `scripts/deploy-sp.ps1`) + Firebase Hosting (`https://mytts.web.app`, Web App ID `1:1044179901556:web:8f3291173cd68f2ee24521`, `firestore.rules` deployed) backed by Firestore (`fastchunks_chunks`, `mytts_conversations`, `mytts_flashcards`) with automatic local JSON fallback (`.data/{chunks,conversations,flashcards}.json`) and user-scoped browser stores (`flashcardDeckStorage.ts`, `sessionHistoryStorage.ts`, `conversationSessionState.ts`).
- **4 Primary SPA Modules (`src/App.tsx`):**
  - `polyglot` (`PolyglotChatStudio.tsx`, `AgentInputDock.tsx`, `ParallelMessageBlock.tsx`, `LanguageColumnCard.tsx`, `AgentContextCard.tsx`): parallel EN/IT/JA translation, per-card voice selection, Quick Dictation (`/api/transcribe-audio` + `/ws/live`), real-time Gemini Live voice sessions (`liveWsClient.ts` + `liveAudioBridge.ts`), YouTube `ytInitialData` search/embed/analysis, and language/date-organized flashcard export.
  - `voices` (`VoiceConfigWorkspace.tsx`, `VoiceLibraryModal.tsx`, `StudioWorkspace.tsx`, `DebateConfigPanel.tsx`, `ScriptViewer.tsx`, `BottomAudioDock.tsx`): unified hub with 5 neural voices (`Puck`, `Kore`, `Aoede`, `Fenrir`, `Enceladus`), 1-voice Solo Reader (`0.8x`–`1.5x` via client `playbackRate` + `preservesPitch = true`), and 2-voice Debate Studio with procedural soundtracks and 44.1 kHz FFmpeg WAV export.
  - `chunks` (`FastChunkAudioApp.tsx`): FastChunks lexical drill with language-scoped persistence (`EN`/`IT`/`JA`), cached neural TTS pronunciation, and 1-click flashcard export.
  - `study` (`StudyArenaView.tsx`, `StudyDeckOverview.tsx`, `FlashcardCreatorPanel.tsx`, `FlashcardCatalogManager.tsx`, `FlashcardImporterModal.tsx`): Anki/Brainscape-style SRS arena supporting single and trilingual (`EN · IT · JA`) AI generation, round-trip multi-format import/export (`JSON`, `CSV/TSV`, `Markdown`, `HTML`) with deduplication preserving SRS progress, timezone-safe `createdDateKey` (`src/utils/flashcardOrganizer.ts`), and deck management.
- **UI Themes & Shell (`DESIGN.md` v8.1.0):** 2 matte OKLCH presets (`obsidian` dark, `slate` light via `light-dark()`), collapsible left `Sidebar` (`280px` <-> `68px`, `Ctrl+B`), right `HistorySidebar` (`320px` <-> `0px`, `Ctrl+H`), `<dialog>.showModal()` native modals (`useNativeDialog`), and Command Palette (`Ctrl+K`).

## 3. Hard Security & Runtime Constraints

- Load `GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, and `AUTH_SESSION_SECRET` strictly from `.env` / Cloud Run secrets; automatic Vertex AI ADC failover (`project: agent-md-506215`, `location: global` for general models and `us-central1` for `gemini-3.8-live`).
- Enforce IP rate limits: `120 req / 15 min` on AI routes and `/api/live/ticket` (`aiLimiter`); `300 req / 15 min` on `/api` (`apiLimiter`).
- Enforce request body limits: `2mb` default; `25mb` on `/api/extract-text`, `/api/transcribe-audio`, and `/api/live-agent-turn`; `50mb` exclusively on `/api/mix-audio`.
- Enforce strict payload allowlists (`validateStrictPayload` / `ROUTE_ALLOWED_KEYS`) rejecting unknown keys with `400`, plus `capText` truncation (`20,000` default; `6,000` on `/api/translate-parallel-chunks`; `5,000` on `/api/synthesize-turn`; `3,000` on `/api/agent-explore`; `2,000` on `/api/synthesize-chunk` and `/api/live-agent-turn`).
- Validate every WAV via dynamic RIFF parsing (`extractWavPcmInfo` / `extractWavDataChunk`) and canonical 44-byte RIFF container (`ensureWavContainer`); invoke FFmpeg strictly via `execFile` with clamped parameters and `finally` temp-file cleanup.

## 4. Non-Negotiable Code Conventions

- TypeScript `7.0.2` (`strict`, `noUnusedLocals`, `noUnusedParameters`, `"lib": ["ES2024", "DOM", "DOM.Iterable"]`).
- Use `catch (err: unknown)` with `instanceof Error` narrowing — never `catch (e: any)`.
- Use semantic `<button type="button">` and native `<dialog>` controls; keep modules `<= 600` lines and functions `<= 60` lines.
- Compute calendar date keys (`YYYY-MM-DD`) exclusively via `toLocalCalendarDateKey` / `calendarDateKeyToEpochMs` (`src/utils/flashcardOrganizer.ts`) to avoid UTC timezone drift.

## 5. Recent Changelog

Older milestones (`2026-10-01` through `2026-11-22`) are archived in [`.context/changelog_archive.md`](changelog_archive.md).

- `[2026-12-02]` Fixed Google session loss on browser refresh behind Firebase Hosting CDN: switched `SESSION_COOKIE_NAME` in `src/server/authSession.ts` from `mytts_session` to `__session` (the sole cookie forwarded by Firebase Hosting rewrites to Cloud Run), added transparent migration from legacy `mytts_session` with fail-closed `__session` precedence, proxy-aware `Secure` detection, `Cache-Control: private, no-store, no-cache, must-revalidate` across auth/user routes, and `cache: 'no-store'` in `src/services/authService.ts`.
- `[2026-12-02]` Isolated `mytts` into its own dedicated named Firestore database `mytts` (`STANDARD`, `southamerica-east1`, `DELETE_PROTECTION_ENABLED`) decoupled from shared `(default)` / `PCM`: migrated `mytts_conversations` (`1` doc) non-destructively, simplified `firestore.rules` to pure server-only default-deny (`allow read, write: if false;`, Score `5/5`, authored via `firestore-rules-author`), pointed `firebase.json`, `scripts/deploy-sp.ps1`, `.github/workflows/deploy.yml`, `.env.example`, and all 3 storage adapters to `FIRESTORE_DATABASE_ID=mytts`; hardened `FirestoreFlashcardAdapter` with atomic `db.runTransaction(...)` + `<= 900 KB` doc-size guard, added Hosting security/COOP/cache headers, quarantined dead `firebase-config.json`, added `tests/firebase-storage-safety.test.ts`, and logged the per-app DB governance rule in Obsidian `Projetos/Ativos/gcloud-radar.md`.
- `[2026-12-02]` Standardized and reorganized repository documentation per `dev-kit`: added `.gitattributes` (LF), created `docs/architecture.md` and `.context/changelog_archive.md`, replaced GitHub boilerplate in `SECURITY.md`, synchronized `AGENTS.md`, `README.md`, `DESIGN.md`, `.context/context.md`, `.context/spec.md`, `.agents/agents/ui-*.md`, and aligned `.github/workflows/deploy.yml` to `~/dev/.yamllint.yaml` (`"on":`, `branches: [main]`), quarantining 9 duplicate/historical files (`0` `lint-markdown.py` / `yamllint` violations).
- `[2026-11-27]` Completed end-to-end audit and hardening (`Suite 28` + `10/10` Zero-Trust Auth + Chrome E2E): hardened OAuth cookie/session modal and `storageRoutes.ts`; split Vertex AI ADC routing (`us-central1` for `gemini-3.8-live`, `global` for `gemini-3.5-transcribe-live`); unified `createLiveStudioFunctionDeclarations`; added `ytInitialData` parser and auto-embed for bare YouTube links; added FastChunks language persistence (`EN`/`IT`/`JA`); hardened CSV/Markdown/JSON flashcard round-trip and deduplication; pruned orphan `POST /api/chunks` and unused `FlashcardDeckDrawer.tsx`; added CI workflow `.github/workflows/quality.yml`.
- `[2026-11-26]` Upgraded `@google/genai` to `^3.6.1`, introduced `src/server/modelRegistry.ts` SSOT (`gemini-4-hydrogen`, `gemini-3.5-flash-lite`, `gemini-3.5-transcribe`, `gemini-3.8-flash-tts`, `gemini-3.8-flash-lite-tts`, `gemini-3.8-live`, `gemini-3.5-transcribe-live`), added dynamic RIFF parsing (`extractWavPcmInfo` / `extractWavDataChunk`), and shipped real-time WebSocket proxy `/ws/live` (`liveWsProxy.ts`, `liveAudioBridge.ts`, `liveWsClient.ts`, `POST /api/live/ticket`).
- `[2026-11-22]` Executed Stage 0–3 UI/UX remediation (`DESIGN.md` v8.1.0, OKLCH 5-plane `light-dark()`, decomposed all 8 monoliths `<= 600` lines), hardened Google OAuth 2.0 Zero-Trust session cookie (`src/server/authSession.ts`), and aligned `.github/workflows/deploy.yml` region to `southamerica-east1`.

## 6. Next Steps

Pending maintenance items tracked for upcoming work:

- [ ] Keep `docs/architecture.md` and `.context/spec.md` synchronized whenever routes, models, or storage collections change.
- [ ] Optional: once `mytts` database stability is confirmed in production, prune the legacy copy of `mytts_conversations` from `(default)` so `(default)` holds exclusively `PCM` data.
