# MyTTS Studio

Estúdio de voz neural, tradução poliglota e estudo SRS baseado nos modelos **Gemini 4 / 3.8 TTS / 3.5 Transcribe / 3.8 Live**, Web Audio API e mixagem broadcast FFmpeg.

## Funcionalidades Principais

1. **Chat Poliglota Multimodal (`EN · IT · JA`) & Gemini Live (`/ws/live`):**
   - Tradução e alinhamento paralelo em 3 idiomas com seletor de voz independente por card e reprodução sequencial (*Trilogia* `EN -> IT -> JA`).
   - Conversação por voz em tempo real via WebSocket (`/ws/live`, `gemini-3.8-live`) com *barge-in* e chamadas de ferramentas (`create_study_flashcard`, `switch_studio_voice`), além de busca e análise multimodal de vídeos do YouTube.
2. **Configuração de Vozes, Leitura Solo e Debate Dialético (2 Vozes):**
   - Catálogo com as 5 vozes neurais oficiais (**Puck**, **Kore**, **Aoede**, **Fenrir**, **Enceladus**) e amostras rápidas de 3 segundos.
   - **Director's Chair Prompting** com direção acústica (`speechMetadata` camelCase), 42 tags prosódicas canônicas (`<breath>`, `<sigh>`, `<short pause>`, `<laugh>`, `<whispers>`) e preservação de pitch (`preservesPitch = true`).
   - Roteirização de debates/podcasts a partir de texto, PDF ou YouTube, trilhas sonoras procedurais e exportação Master WAV 44.1 kHz via FFmpeg *sidechain*.
3. **Ditado por Microfone & Transcrição Inteligente:**
   - Transcrição pontuada em lote (`/api/transcribe-audio`, `gemini-3.5-transcribe`) e ditado ao vivo (`/ws/live`, `gemini-3.5-transcribe-live`).
4. **FastChunks (Treino Lexical de Idiomas):**
   - Blocos coloquiais em inglês, italiano e japonês com síntese neural em cache L1/L2, persistência por idioma e envio em 1 clique para flashcards.
5. **Área de Estudo & Flashcards SRS:**
   - Criação manual, autocompletar e geração **Trio `EN · IT · JA`** via IA (`POST /api/generate-flashcard`).
   - Importação e exportação *round-trip* (`JSON`, `CSV/TSV` Anki, `Markdown`, `HTML`) com deduplicação e organização por **Língua** e **Data Local (`YYYY-MM-DD`)** sem drift de fuso horário.

## Arquitetura em Alto Nível

```mermaid
graph TD
    Client["Frontend (React 19 + Tailwind v4 + Web Audio)"] -->|REST /api/*| Server["Backend (Express 4 + ws / Cloud Run)"]
    Client <-->|WS /ws/live + HMAC ticket| Server
    Server -->|TTS Hybrid| GeminiTTS["gemini-3.8-flash-tts / lite-tts"]
    Server -->|Reasoning & Fast| GeminiText["gemini-4-hydrogen / 3.5-flash-lite"]
    Server -->|Batch & Live Voice| GeminiLive["gemini-3.5-transcribe / 3.8-live"]
    Server -->|Persistência por userId| Firestore["Cloud Firestore / .data fallback"]
```

Para diagramas de sequência, ADRs e estratégia de recuperação, consulte [`docs/architecture.md`](docs/architecture.md).

## Stack & Modelos (SSOT em `src/server/modelRegistry.ts`)

- **Frontend:** React 19, TypeScript 7 (`strict`), Tailwind CSS v4 (`@tailwindcss/vite`), Vite 8, `motion`, `lucide-react`, Outfit + Plus Jakarta Sans / Inter + IBM Plex Mono / JetBrains Mono.
- **Backend:** Node.js `>= 22.12`, Express 4, `ws` 8 (`/ws/live`), `tsx`, `@google/genai ^3.6.1`, `@google-cloud/firestore ^9.3.0`, `google-auth-library ^11.3.4`, `helmet`, `express-rate-limit`.
- **Infraestrutura:** Google Cloud Run (`southamerica-east1`, projeto `agent-md-506215`), Firebase Hosting (`https://mytts.web.app`), GitHub Actions (`.github/workflows/quality.yml` e `deploy.yml`).
- **Modelos Ativos:**
  - `gemini-3.8-flash-tts` / `gemini-3.8-flash-lite-tts`: síntese neural híbrida com `speechMetadata` nativo.
  - `gemini-4-hydrogen` / `gemini-3.5-flash-lite`: roteirização, tradução paralela, flashcards e extração multimodal.
  - `gemini-3.5-transcribe` / `gemini-3.5-transcribe-live`: transcrição inteligente em lote e ao vivo.
  - `gemini-3.8-live`: agente conversacional bidirecional em tempo real (`us-central1`).

## Execução Local

### Pré-requisitos

- Node.js `>= 22.12` (ou `24+`)
- FFmpeg no `PATH` (opcional para mixagem `/api/mix-audio`)
- Chave `GEMINI_API_KEY` ou Application Default Credentials (Vertex AI ADC)

### Instalação e Comandos

```powershell
# Instalar dependências a partir do lockfile
npm ci

# Configurar variáveis de ambiente locais (nunca versionar .env)
Copy-Item .env.example .env

# Executar em desenvolvimento (http://localhost:3002)
npm run dev

# Executar portões de verificação
npm run lint
npm test
npx --no-install tsx --test tests/auth-zero-trust.test.ts
npm run build
```

## Deploy no Google Cloud Run

O deploy canônico para São Paulo (`southamerica-east1`) utiliza [`scripts/deploy-sp.ps1`](scripts/deploy-sp.ps1) (ou o workflow `.github/workflows/deploy.yml`), carregando segredos via Secret Manager / ambiente seguro sem expor chaves na linha de comando:

```powershell
./scripts/deploy-sp.ps1
```

## Documentação

- [`AGENTS.md`](AGENTS.md): Governança local do repositório, comandos canônicos e memória evolutiva.
- [`.context/context.md`](.context/context.md): Estado autoritativo do projeto, fronteiras de segurança e changelog recente.
- [`.context/spec.md`](.context/spec.md): Contratos funcionais dos módulos SPA, endpoints REST e protocolo `/ws/live`.
- [`.context/changelog_archive.md`](.context/changelog_archive.md): Arquivo histórico compacto de marcos anteriores.
- [`docs/architecture.md`](docs/architecture.md): Topologia, fluxos Mermaid, ADRs, persistência e rollback.
- [`DESIGN.md`](DESIGN.md): Single Source of Truth visual (OKLCH 5-Plane Tactile Matte v8.1.0, acessibilidade e tokens).
- [`SECURITY.md`](SECURITY.md): Política de segurança, controles Zero-Trust e reporte de vulnerabilidades.
