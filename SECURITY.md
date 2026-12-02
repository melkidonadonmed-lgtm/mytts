# Security Policy (`mytts`)

## Supported Versions

Security fixes are applied to the active `main` branch (`v2.1`, deployed to Google Cloud Run `southamerica-east1` and Firebase Hosting `https://mytts.web.app`).

| Version / Branch | Supported |
| :--- | :--- |
| `main` (`v2.1`) | Yes |
| Older commits / tags | No |

## Active Security Controls

- **Secrets Isolation:** `GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, and `AUTH_SESSION_SECRET` are loaded strictly from `.env` (git-ignored) or Cloud Run runtime secrets. No AI API keys are exposed to the browser bundle.
- **Zero-Trust Session Auth (`src/server/authSession.ts`):** Google OAuth 2.0 ID tokens are verified server-side via `google-auth-library` (`verifyIdToken`, fail-closed `401`) and bound to an HMAC-SHA256 signed `HttpOnly` `__session` cookie (required for Firebase Hosting CDN passthrough to Cloud Run). Spoofed `X-User-Id: google_*` headers are rejected (`401`). Real-time `/ws/live` upgrades require single-use HMAC tickets issued via `POST /api/live/ticket`.
- **Transport, Rate Limits & Input Validation:** Express `helmet` headers, IP rate limits (`120 req / 15 min` on AI routes and `/api/live/ticket`; `300 req / 15 min` on `/api`), explicit request body caps (`2mb` / `25mb` / `50mb`), `capText` truncation, and strict payload allowlists (`ROUTE_ALLOWED_KEYS`) rejecting unknown fields with `400`.
- **Audio & Subprocess Hardening:** RIFF WAV chunks are parsed dynamically (`extractWavPcmInfo` / `extractWavDataChunk`); FFmpeg is invoked exclusively via `execFile` (zero shell interpolation) with clamped parameters, timeout guards, magic-byte validation, and `finally` temp-file cleanup.
- **Database Isolation:** Cloud Firestore rules (`firestore.rules`) restrict personal records strictly to the authenticated owner (`userId`).

## Reporting a Vulnerability

If you discover a security vulnerability in MyTTS Studio:

1. **Do not** open a public issue containing exploit details, credentials, or sensitive payloads.
2. Report privately to the repository maintainer via GitHub Private Vulnerability Reporting (Security Advisories) or direct contact with reproduction steps, affected endpoint/component, and impact assessment.
3. Initial acknowledgment is targeted within 72 hours, followed by triage and a coordinated fix on `main` (verified via `tests/auth-zero-trust.test.ts` and CI quality gates).
