# Architecture (`mytts` — MyTTS Studio)

## Overview

**MyTTS Studio** is a full-stack neural voice workstation built with a React 19 + Tailwind CSS v4 SPA frontend and an Express 4 + `ws` 8 Node.js backend (`tsx server.ts`) deployed to Google Cloud Run (`southamerica-east1`) behind Firebase Hosting (`https://mytts.web.app`).

Core responsibilities are cleanly separated across four layers:

- **SPA Shell & Modules (`src/App.tsx`, `src/components/`):** 4 primary workspaces (`polyglot`, `voices`, `chunks`, `study`) plus native Top-Layer `<dialog>` modals (`AuthModal`, `CommandPaletteModal`, `ArchitectureModal`, `ExportInteractionModal`, `FlashcardImporterModal`).
- **Client Audio & State Engines (`src/utils/`, `src/services/`):** Web Audio API playback (`audioEngine.ts`), 42-tag prosody calibration (`prosodyEngine.ts`), procedural soundtracks (`proceduralSoundtracks.ts`), L1/L2 cache (`audioCache.ts`), 16 kHz/24 kHz real-time PCM bridge (`liveAudioBridge.ts`), and typed REST/WebSocket clients (`apiClient.ts`, `polyglotClient.ts`, `liveWsClient.ts`).
- **Modular Backend & Real-Time Proxy (`server.ts`, `src/server/`):** Single-source model registry (`modelRegistry.ts`), fail-closed OAuth + HMAC cookie/ticket auth (`authSession.ts`), strict request allowlists (`validators.ts`), dynamic RIFF WAV container enforcement (`audioContainer.ts`), 5 REST routers (`src/server/routes/*.ts`), and the bidirectional Gemini Live WebSocket proxy (`liveWsProxy.ts` at `/ws/live`).
- **Dual Persistence (`src/services/*Storage.ts`):** Cloud Firestore (`southamerica-east1`) with seamless local JSON fallback (`.data/*.json`) for development.

## Folder Structure

```text
mytts/
  server.ts                     # Express HTTP server + /ws/live upgrade + Vite/static serving
  src/
    App.tsx                     # Root SPA shell, keyboard shortcuts, and 4-module router
    components/                 # UI modules (polyglot/, study/, audio/, app/, ui/)
    config/                     # Theme presets and token bindings (tokens.ts)
    hooks/                      # Session/history orchestration hooks
    server/                     # Backend SSOT (modelRegistry, geminiClient, authSession, validators, liveWsProxy, routes/)
    services/                   # Client API/WS clients and Firestore/local storage adapters
    styles/                     # Foundation, scoped glassmorphism & OKLCH tokens (ui-foundation.css, ui-glass.css, globals.css, theme.css)
    types/                      # Shared TypeScript 7 strict contracts
    utils/                      # Audio/WAV, prosody, soundtracks, live bridge, parsers, organizers
  tests/                        # Deterministic audio/security/organizer test suites
  .context/                     # dev-kit state triad (context.md, spec.md, changelog_archive.md)
  docs/                         # Architecture reference (architecture.md)
  scripts/                      # Cloud Run São Paulo deployment (deploy-sp.ps1) and visual audit helper
```

## UX Navigation Map

```mermaid
graph TD
    Shell["Sidebar Rail (Ctrl+B) + Mobile Header + Ctrl+K"] --> P["1. Polyglot Chat (EN / IT / JA + Live WS + YouTube)"]
    Shell --> V["2. Voice Configuration (Catalog, Solo 1x, Debate 2x)"]
    Shell --> C["3. FastChunks (EN / IT / JA Lexical Drill)"]
    Shell --> S["4. Study Arena (SRS Decks, Review, Create & Import)"]
    Shell --> H["Right HistorySidebar (Ctrl+H) & Native Dialogs"]

    P --> P1["Parallel 3-Column Alignment + Per-Card Voices"]
    P --> P2["Unified Input Dock + Quick Dictation + Gemini Live (/ws/live)"]
    P --> P3["YouTube ytInitialData Search, Embed & Grounded Explore"]

    V --> V1["5-Voice Neural Catalog + 3s Previews + Favorites"]
    V --> V2["Solo Reader (1 Voice, playbackRate + preservesPitch)"]
    V --> V3["Debate Studio (2 Voices + ScriptViewer + FFmpeg Mix)"]

    C --> C1["Cached Neural Pronunciation + Shadowing + 1-Click Flashcard"]
    S --> S1["Deck/Language/Date Catalog + Round-Trip JSON/CSV/MD/HTML"]
    V --> Dock["BottomAudioDock (Scrubber, Procedural Soundtracks, WAV Export)"]
```

## Data Flow

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant SPA as Frontend (React 19 + Web Audio)
    participant API as Backend (Express 4 + ws / Cloud Run)
    participant Gemini as Gemini / Vertex AI (modelRegistry SSOT)
    participant Store as Firestore / .data Fallback

    User->>SPA: Sign in (Google GSI) or continue as isolated guest
    SPA->>API: POST /api/auth/google (ID Token)
    API-->>SPA: Set-Cookie __session (HttpOnly HMAC-SHA256, Firebase Hosting CDN passthrough)

    alt Expressive TTS Synthesis
        User->>SPA: Play card, narration, or debate turn
        SPA->>API: POST /api/synthesize-speech (or /synthesize-turn, /synthesize-chunk)
        API->>API: Validate allowlist + capText + buildExpressiveTtsTranscript (42 tags)
        API->>Gemini: gemini-3.8-flash-tts / gemini-3.8-flash-lite-tts (camelCase speechMetadata)
        Gemini-->>API: 24 kHz 16-bit mono PCM
        API->>API: ensureWavContainer + extractWavPcmInfo
        API-->>SPA: Canonical RIFF WAV (Base64) + durationSec
        SPA->>SPA: Play via Web Audio / HTML5 (preservesPitch = true) + cache
    else Real-Time Gemini Live Voice (/ws/live)
        User->>SPA: Start Live Voice or Live Dictation
        SPA->>API: POST /api/live/ticket (authenticated)
        API-->>SPA: Single-use HMAC ticket
        SPA->>API: WS Upgrade /ws/live?ticket=...
        API->>Gemini: Vertex ADC Live Session (gemini-3.8-live us-central1 / gemini-3.5-transcribe-live global)
        SPA<-->API: 16 kHz PCM mic uplink / 24 kHz PCM voice downlink + NON_BLOCKING tool calls
    end

    SPA->>API: Sync conversations, chunks, or flashcards
    API->>Store: Read/write scoped strictly to verified userId
```

## External Integrations

- **Google Gemini API & Vertex AI (`@google/genai ^3.6.1`):** Configured via `src/server/geminiClient.ts`. Supports `AQ.` Vertex Express (`vertexai: true`), `AIza` AI Studio (`vertexai: false`), and automatic Vertex AI ADC failover (`agent-md-506215`, `global` for standard models and `us-central1` for `gemini-3.8-live`).
- **Google Identity Services (`google-auth-library ^11.3.4`):** Server-side `verifyIdToken` validation for Google OAuth 2.0 logins.
- **Google Cloud Firestore (`@google-cloud/firestore ^9.3.0`):** Primary document store in `southamerica-east1` (`fastchunks_chunks`, `mytts_conversations`, `mytts_flashcards`), falling back automatically to `.data/*.json` when cloud credentials are absent locally.
- **FFmpeg (Local Binary / Container):** Invoked strictly via `execFile` in `src/server/routes/ttsRoutes.ts` (`POST /api/mix-audio`) for broadcast sidechain ducking and 44.1 kHz mastering.
- **YouTube oEmbed & Public Search HTML:** Used read-only by `GET /api/youtube/metadata` and `src/utils/youtubeHelper.ts` (`ytInitialData` parser).

## Architecture Decision Records (ADRs)

The following table records the foundational architecture decisions governing MyTTS Studio:

| ID & Title | Date & Status | Chosen Decision & Rationale | Consequences & Evidence |
| :--- | :--- | :--- | :--- |
| `ADR-001` Single-Source Model Registry | 2026-11-26 (`Accepted`) | Centralize all 7 active Gemini model IDs, cascades, and Gemini 4 config sanitization in `src/server/modelRegistry.ts` and `geminiClient.ts`. | Prevents retired model regressions (`2.5-*`/`3.1-*`) and Gemini 4 sampling parameter rejections; verified in `tests/audio-engine.test.ts`. |
| `ADR-002` Server-Side Proxy & Zero-Trust Session | 2026-11-22 (`Accepted`) | Keep all AI credentials server-side; verify Google ID tokens via `google-auth-library` and issue HMAC-SHA256 `HttpOnly` cookies + single-use `/ws/live` tickets (`authSession.ts`). | Eliminates client secret exposure and `X-User-Id` spoofing; verified by `10/10` tests in `tests/auth-zero-trust.test.ts`. |
| `ADR-003` Hybrid TTS + Client Playback Rate | 2026-11-26 (`Accepted`) | Synthesize canonical `1.0x` WAV (`gemini-3.8-flash-lite-tts` for chunks/short phrases `<= 220` chars; `gemini-3.8-flash-tts` for flagship audio) and control speed client-side via `playbackRate` + `preservesPitch = true`. | Maximizes cache hit rate and latency/cost efficiency while preventing prosodic distortion; verified across `Suite 14–28`. |
| `ADR-004` UI Foundation + Scoped 3-Plane Glass SSOT | 2026-12-02 (`Accepted`) | Layer `ui-foundation.css` + scoped `ui-glass.css` (`<= 3` blurred chrome planes, `data-fx="reduced"`, `light-dark()` in `globals.css`, `DESIGN.md` v9.0.0) and mounted `<dialog>` top-layer exits (`closeTopLayer()`). | Preserves reading clarity on solid workspaces and WCAG 2.2 AA contrast while giving docks/modals optical glass depth and full reduced-transparency/motion fallbacks. |

## Persistent Data and Recovery

- **Owners and Storage:** Repository owner (`melki`) operates the dedicated named Cloud Firestore database `mytts` (`STANDARD`, `FIRESTORE_NATIVE`, `DELETE_PROTECTION_ENABLED`) in GCP project `agent-md-506215` (`southamerica-east1`, isolated from `(default)` / `PCM`), holding server-only collections (`fastchunks_chunks`, `mytts_conversations`, `mytts_flashcards`) with atomic transaction writes and `<= 900 KB` doc-size guards (`flashcardStorage.ts`). Client SDK access to `mytts` is strictly denied via pure default-deny `firestore.rules` (`allow read, write: if false;`). Local dev fallback stores non-production JSON in git-ignored `.data/*.json`.
- **Scope and Exclusions:** Persistent user records (chunks, conversation transcripts, SRS flashcards) live in Firestore; synthesized WAV audio is ephemeral/cached in memory only and excluded from durable storage. Secrets live exclusively in `.env` (local) or Cloud Run environment/Secret Manager (production).
- **Backup Policy & Classification:** User study content is personal non-clinical application data (zero medical PII). Flashcards and conversations support user-initiated JSON/CSV/Markdown export directly from the UI; Firestore Point-in-Time Recovery (PITR) is currently `POINT_IN_TIME_RECOVERY_DISABLED` (`3600s` version retention, budgeted separately).
- **Recovery Objectives & Isolated Restoration:** Formal RPO/RTO targets and an isolated Firestore restore drill have not yet been executed (`Status: Not yet verified`). Never run destructive writes against production collections without an isolated export first.

## Task-Scoped Rollback

1. Record the pre-change Git commit (`git rev-parse --short HEAD`) and list only files modified by the active task; preserve unrelated local changes.
2. For code or documentation regressions, revert only the task's files or commits (`git checkout <commit> -- <paths>` or `git revert <commit>`) without broad resets (`git reset --hard`) or deleting `.env` / `.data/`.
3. For Cloud Run regressions, route 100% of traffic back to the prior healthy revision (`gcloud run services update-traffic mytts --region southamerica-east1 --to-revisions <previous-rev>=100`) after explicit operator confirmation.
4. Re-verify `npm run lint`, `npm test`, `npx --no-install tsx --test tests/auth-zero-trust.test.ts`, and `GET /api/health`.

## How to Run

```powershell
# Reproducible install from lockfile
npm ci

# Local development server (http://localhost:3002)
npm run dev

# Verification gates
npm run lint
npm test
npx --no-install tsx --test tests/auth-zero-trust.test.ts
npm run build
```
