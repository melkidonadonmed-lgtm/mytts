# SPEC.md — Functional Contracts, REST & WebSocket APIs (`mytts`)

## 1. Objective and Boundaries

- **What this system provides:** A full-stack neural voice workstation (React 19 SPA + Express 4 / `ws` 8 backend) delivering trilingual parallel translation (`EN`/`IT`/`JA`), Director's Chair neural TTS (`gemini-3.8-flash-tts` / `gemini-3.8-flash-lite-tts`), dual-speaker debate scripting and FFmpeg sidechain mixing, batch and live speech transcription (`gemini-3.5-transcribe` / `gemini-3.5-transcribe-live`), real-time Gemini Live voice conversations (`/ws/live`), FastChunks lexical drills, and Anki/Brainscape-style SRS flashcards.
- **Non-Goals:** Multi-tenant enterprise RBAC/billing, server-side permanent audio file hosting/CDN, direct client-side Gemini API key exposure, or support for retired `gemini-2.5-*` / `gemini-3.1-*` models.

## 2. SPA UI Functional Modules (`src/App.tsx`)

| Tab / Modal (`ActiveTab`) | Primary Components & Services | Functional Contract |
| :--- | :--- | :--- |
| Global Shell & Navigation | `src/App.tsx`, `src/utils/navigationOrganizer.ts`, `src/components/Sidebar.tsx`, `src/components/HistorySidebar.tsx`, `src/components/MobileAppHeader.tsx` | Grouped navigation (`studio` vs. `retention`), contextual sub-trees (`voices` & `study`), clickable breadcrumbs, `Alt+1..4` / `Ctrl+K` / `Ctrl+B` / `Ctrl+H` shortcuts, collapsible icon rail (`68px`), and mobile sub-tab strip |
| `polyglot` | `src/components/PolyglotChatStudio.tsx`, `AgentInputDock.tsx`, `ParallelMessageBlock.tsx`, `LanguageColumnCard.tsx`, `AgentContextCard.tsx`, `src/services/conversationSessionState.ts`, `src/services/liveWsClient.ts` | Parallel EN/IT/JA translation with per-card voice selectors, Quick Dictation (`/api/transcribe-audio` + live WS), real-time Gemini Live voice sessions (`/ws/live` with HTTP fallback), Web/YouTube exploration with embedded player, and persistent flashcard saving |
| `voices` | `src/components/VoiceConfigWorkspace.tsx`, `VoiceLibraryModal.tsx`, `StudioWorkspace.tsx`, `DebateConfigPanel.tsx`, `ScriptViewer.tsx`, `BottomAudioDock.tsx` | Unified Voice Configuration hub across 3 keyboard-navigable sub-tabs: `catalog` (5 neural voices + favorites by language), `solo` (1-voice reader `0.8x`–`1.5x` with `preservesPitch` and `.txt`/`.md`/`.pdf` ingestion), and `debate` (2-voice `debate`/`podcast`/`bar_chat`/`dinner` formats with procedural soundtracks & 44.1 kHz WAV export) |
| `chunks` | `src/components/FastChunkAudioApp.tsx` | FastChunks lexical trainer on Bento Grid with language selector (`EN`/`IT`/`JA`), Gemini chunk extraction, cached neural pronunciation, 1-click flashcard export, and quick bridges to `study` and `polyglot` |
| `study` | `src/components/StudyArenaView.tsx`, `StudyDeckOverview.tsx`, `FlashcardCreatorPanel.tsx`, `FlashcardCatalogManager.tsx`, `FlashcardImporterModal.tsx`, `src/utils/flashcardOrganizer.ts` | SRS Study Arena across 3 WAI-ARIA sub-tabs (`decks`, `review`, `create`) with deck/language/date overview, SRS queue, single and trilingual AI generation, round-trip importer (`JSON`, `CSV/TSV`, `Markdown`, `HTML`), and hierarchical catalog |
| Native Modals (`<dialog>`) | `AuthModal.tsx`, `CommandPaletteModal.tsx`, `ArchitectureModal.tsx`, `ExportInteractionModal.tsx`, `FlashcardImporterModal.tsx` | Top-Layer `<dialog>.showModal()` managed by `src/utils/nativeDialog.ts` (`closedby="any"` + pointer rect fallback) |

## 3. REST & WebSocket Contracts (`server.ts`, `src/server/routes/*`, `src/server/liveWsProxy.ts`)

Global transport & security boundaries:

- **Rate limits:** `aiLimiter` = `120 req / 15 min` per IP on AI routes and `/api/live/ticket`; `apiLimiter` = `300 req / 15 min` per IP on `/api`.
- **Body caps:** `50mb` on `/api/mix-audio`; `25mb` on `/api/extract-text`, `/api/transcribe-audio`, `/api/live-agent-turn`; `2mb` on all other routes.
- **Input guards:** Strict key allowlists (`validateStrictPayload` / `ROUTE_ALLOWED_KEYS`) returning `400` on unknown fields; `capText` caps (`20,000` default; `6,000` on `/api/translate-parallel-chunks`; `5,000` on `/api/synthesize-turn`; `3,000` on `/api/agent-explore`; `2,000` on `/api/synthesize-chunk` and `/api/live-agent-turn`).
- **Model SSOT (`src/server/modelRegistry.ts`):** Reasoning `gemini-4-hydrogen`, Fast text `gemini-3.5-flash-lite`, Batch transcription `gemini-3.5-transcribe`, Flagship TTS `gemini-3.8-flash-tts`, Fast TTS `gemini-3.8-flash-lite-tts` (chunks & speech `<= 220` chars), Live voice agent `gemini-3.8-live` (`us-central1`), Live transcription `gemini-3.5-transcribe-live` (`global`).

### 3.1. Studio & Transcription (`src/server/routes/studioRoutes.ts`)

- `POST /api/extract-text` (up to `25mb`): Extracts and sanitizes plain text or base64 PDF via `TEXT_FAST_CASCADE` (`gemini-3.5-flash-lite` -> `gemini-4-hydrogen`), returning `{ success, text, fileName, wordCount }`.
- `POST /api/generate-script`: Generates dual-speaker scripts (`debate`, `podcast`, `bar_chat`, `dinner`) via `TEXT_REASONING_CASCADE` (`gemini-4-hydrogen` -> `gemini-3.5-flash-lite`) using structured JSON schema and canonical vocal tags (`<breath>`, `<sigh>`, `<laugh>`, `<chuckle>`, `<short pause>`).
- `POST /api/transcribe-audio` (up to `25mb`): Punctuated microphone transcription via `TRANSCRIBE_CASCADE` (`gemini-3.5-transcribe` SMART mode -> `gemini-4-hydrogen`).

### 3.2. Neural TTS & Broadcast Mixing (`src/server/routes/ttsRoutes.ts`)

- `POST /api/synthesize-speech`: Hybrid TTS (`gemini-3.8-flash-lite-tts` for `<= 220` chars, `gemini-3.8-flash-tts` otherwise) with camelCase `speechMetadata: { speaker, style }`, 42 canonical vocal tags in `part.text`, canonical `1.0x` rate, and dynamic RIFF WAV validation (`ensureWavContainer`).
- `POST /api/synthesize-turn`: Synthesizes an individual debate turn (`{ turn, speakerName, voiceId, language }`) returning `{ success, turnNumber, audioBase64, mimeType: "audio/wav", durationSec }`.
- `POST /api/preview-voice`: Generates a 3-second voice sample (`{ voiceId, speakerName, language }`) using `gemini-3.8-flash-tts`.
- `POST /api/synthesize-chunk`: Synthesizes a lexical chunk pronunciation via `gemini-3.8-flash-lite-tts`.
- `POST /api/mix-audio` (up to `50mb`): Server-side broadcast mixing via `execFile('ffmpeg', ...)` (`asplit=2[voice_sc][voice_mix]`, `sidechaincompress`, `amix`, `aresample=44100`, 30s timeout, magic-byte validation, `finally` temp cleanup).

### 3.3. Polyglot, FastChunks & Flashcards Generation (`src/server/routes/studyRoutes.ts`)

- `POST /api/generate-chunks`: Generates `1..20` colloquial chunks in the requested language (`en-US`, `it-IT`, `ja-JP`) and persists them under the verified `userId`.
- `POST /api/translate-parallel-chunks`: Semantic trilingual alignment (`en`, `it`, `ja`, `jaPronunciation`) up to `6,000` chars without hardcoded fallbacks (surfaces real HTTP `429`/`502`).
- `POST /api/generate-flashcard`: Single or trilingual (`trilingual: true`) pedagogical Anki flashcard generation with normalized `language` and timezone-safe `createdDateKey` (`YYYY-MM-DD`).

### 3.4. Gemini Live WebSocket, Live Agent & YouTube (`src/server/routes/agentRoutes.ts`, `src/server/liveWsProxy.ts`)

- `POST /api/live/ticket`: Issues a single-use, short-lived HMAC-signed ticket for authenticating WebSocket upgrades (`aiLimiter` protected).
- `WS /ws/live`: Bidirectional real-time proxy supporting `gemini-3.8-live` (`us-central1`, 16 kHz PCM input / 24 kHz PCM output, barge-in, session resumption, `NON_BLOCKING` function calling via `createLiveStudioFunctionDeclarations`: `create_study_flashcard`, `switch_studio_voice`) and `gemini-3.5-transcribe-live` (`global`, SMART dictation).
- `POST /api/live-agent-turn` (up to `25mb`): HTTP fallback turn for Live Mic with `NON_BLOCKING` function calling.
- `GET /api/youtube/metadata` & `POST /api/agent-explore`: YouTube oEmbed metadata, `ytInitialData` video search, grounded web search (`googleSearch`), and multimodal YouTube video analysis (`ask_intent`, `translate_video`, `summary_dialogue`, `extract_expressions`, `custom_prompt`, optional `clipRange`).

### 3.5. Zero-Trust Auth, Persistence & Health (`src/server/routes/storageRoutes.ts`, `server.ts`)

- `GET /api/auth/config`, `GET /api/auth/me`, `POST /api/auth/google`, `POST /api/auth/logout`: Google Identity Services configuration, fail-closed `verifyIdToken`, and signed `HttpOnly` `__session` cookie lifecycle (preserved across Firebase Hosting CDN rewrites, with `private, no-store` cache headers).
- `GET /api/chunks`, `DELETE /api/chunks/:id`: User-scoped FastChunks storage (`fastchunks_chunks` / `.data/chunks.json`).
- `GET /api/conversations`, `POST /api/conversations`, `DELETE /api/conversations/:id`, `DELETE /api/conversations`: User-scoped conversation history (`mytts_conversations` / `.data/conversations.json`).
- `GET /api/flashcards`, `POST /api/flashcards`, `DELETE /api/flashcards/:id`, `DELETE /api/flashcards`: User-scoped flashcard persistence (`mytts_flashcards` / `.data/flashcards.json`).
- `GET /api/health`: Returns `{ status, service, modelTts, modelTtsFast, modelGen, modelFast, modelTranscribe, modelLiveAgent, modelLiveTranscribe, authMode, geminiKeyConfigured, project, location, storage, uptimeSec }`.
- Unknown `/api/*` routes return structured `404 JSON` (`{ success: false, error: "Endpoint não encontrado: ..." }`).

## 4. Definition of Done

Verify all applicable gates before closing any change to contracts or implementation:

- [ ] `npm run lint` (`tsc --noEmit`) exits `0` with zero strict-mode diagnostics.
- [ ] `npm test` (`tsx test-audio-engine.ts`) and `npx --no-install tsx --test tests/auth-zero-trust.test.ts` pass completely.
- [ ] `npm run build` (`vite build`) produces `dist/` cleanly with zero errors.
- [ ] `python ~/dev/repos/dev-kit/tools/lint-markdown.py --max-bytes 25000 --max-lines 300 .` exits `0` after any documentation update.
