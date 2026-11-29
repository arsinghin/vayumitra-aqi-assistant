# VayuMitra — Urban Air Quality Assistant

[![CI](https://github.com/arsinghin/vayumitra-aqi-assistant/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/arsinghin/vayumitra-aqi-assistant/actions/workflows/ci.yml?query=branch%3Amain)
[![License: MIT](https://img.shields.io/badge/License-MIT-0f766e.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178c6.svg)](tsconfig.json)
[![React](https://img.shields.io/badge/React-19-149eca.svg)](package.json)

VayuMitra is a production-grade, accessible React + TypeScript web application built for Indian families, commuters, seniors, and Resident Welfare Associations (RWAs) to turn real-time Indian air quality readings into practical, low-emission daily decisions.

## Key Capabilities

- **Telemetry-First Live Pan-India AQI**: Loads real-time pollutant readings (`PM2.5`, `PM10`, `NO₂`, `CO`, `O₃`), deterministic CPCB Indian NAQI scores, and a 12-hour IST trajectory for any Indian town or city (via pan-India search, quick-select metros, GPS location, or sample scenarios).
- **Strictly On-Demand AI Action Plan**: Initial page loads, city/town searches, GPS lookups, preset clicks, and household/language updates fetch live AQI telemetry only—zero background AI calls are dispatched until the user explicitly clicks **Generate Action Plan**.
- **3 Actionable Guidance Pillars**:
  1. **Low-Emission Daily Routine Planner** (Morning / Afternoon / Evening outdoor safety windows, commute-mode shifts, and trip-chaining advice).
  2. **Indoor Air Quality (IAQ) Action Hacks** tailored to whether the household owns an air purifier.
  3. **Sustainable Alternatives & Community Bulletin** with quantified *Why & Direct Impact* metrics and one-click clipboard copy for RWA sharing.
- **Context-Aware Follow-Up Q&A**: User-triggered practical Q&A grounded in the currently loaded town's live readings and household profile.
- **Bilingual & Accessible (WCAG 2.1 AA)**: Full English and Hindi (`हिंदी`) interface with semantic landmarks, `aria-live` / `aria-busy` regions, keyboard-accessible combobox, and explicit **Sensor Unavailable** resilience when all sensors are offline.

## System Architecture & Data Flow

```
┌────────────────────────────────────────────────────────────────────────────┐
│  React 19 + TypeScript SPA (src/) — ZERO Browser API Keys / ZERO Secrets  │
│  • Telemetry-first live AQI Hero + strictly on-demand AI Action Plan CTA  │
│  • Memoized Workspace Sections + WAI-ARIA Combobox + aria-live / aria-busy │
│  • Bounded LRU 15-min TTL Caches (AQI + 10-pt AQI Bucket AI Deduplication) │
│  • Typed ServiceError Layer + Runtime JSON Validation + AbortController    │
└───────────────────┬────────────────────────────────────┬───────────────────┘
                    │ GET /api/air-quality, /api/cities  │ POST /api/recommendations, /api/ask
                    ▼                                    ▼
┌────────────────────────────────────────────────────────────────────────────┐
│    Vercel Serverless Functions (api/*.ts) / Local Express Server (dev)     │
│    • Same-origin check · Per-IP sliding-window rate limit · 16 KB cap      │
└───────────────────┬────────────────────────────────────┬───────────────────┘
                    │                                    │
                    ▼                                    ▼
┌────────────────────────────────────┐  ┌────────────────────────────────────┐
│  Live Pan-India Telemetry Sources  │  │  3-Tier Resilient AI Failover      │
│  • Open-Meteo Air Quality (Primary)│  │  1. Gemini (gemini-4-hydrogen)     │
│  • Open-Meteo Geocoding (IN only)  │  │  2. OpenRouter Nemotron 3 Ultra    │
│  • OpenAQ v3 Ground Stations (opt) │  │  3. NVIDIA NIM Nemotron 3 Ultra    │
└────────────────────────────────────┘  │     (SSE streaming + same-key fast │
                                        │      Nemotron 3.5 Lightning backup)│
                                        └────────────────────────────────────┘
```

## Official CPCB Indian NAQI Formula

VayuMitra computes Indian National AQI deterministically in `src/utils/naqiCalculator.ts` directly from live sensor readings (`PM2.5`, `PM10`, `NO₂`, `CO`, `O₃`)—never allowing an LLM to guess or alter AQI numbers.

For each reported pollutant $p$ with live concentration $C_p$ falling inside official Central Pollution Control Board (CPCB) breakpoint interval $[BP_{\text{Lo}}, BP_{\text{Hi}}]$ mapped to sub-index range $[I_{\text{Lo}}, I_{\text{Hi}}]$:

$$I_p = \text{round}\left(\frac{I_{\text{Hi}} - I_{\text{Lo}}}{BP_{\text{Hi}} - BP_{\text{Lo}}} \cdot (C_p - BP_{\text{Lo}}) + I_{\text{Lo}}\right)$$

$$\text{NAQI} = \max_{p \in \{\text{PM2.5}, \text{PM10}, \text{NO}_2, \text{CO}, \text{O}_3\}} I_p$$

- **Null-Sensor Resilience**: Missing or non-finite pollutant fields return `null` (rendered cleanly as `—` / `Not reported`, never `NaN` or `0`). If all five sensors are offline simultaneously (`hasValidReading: false`), VayuMitra displays a neutral **Sensor Unavailable** badge and disables AI plan generation rather than showing a misleading `0 Good` score.
- **6 CPCB Bands**: `0–50` Good · `51–100` Satisfactory · `101–200` Moderate · `201–300` Poor · `301–400` Very Poor · `401–500` Severe.

## API Endpoints & Data Sources

| Route | Method | Upstream Source | Caching & Protection |
| :--- | :---: | :--- | :--- |
| `/api/air-quality` | `GET` | `https://air-quality-api.open-meteo.com/v1/air-quality` + optional `https://api.openaq.org/v3/locations` | Coordinate validation, `s-maxage=300`, 60 req/min/IP |
| `/api/cities` | `GET` | `https://geocoding-api.open-meteo.com/v1/search?countryCode=IN` | Query sanitization (`2..60` chars), `s-maxage=86400`, 60 req/min/IP |
| `/api/recommendations` | `POST` | 3-tier AI chain (Gemini → OpenRouter → NVIDIA NIM) | Structured payload schema, 16 KB cap, 12 req/min/IP |
| `/api/ask` | `POST` | 3-tier AI chain (Gemini → OpenRouter → NVIDIA NIM) | Delimiter-hardened Q&A (`3..300` chars), 16 KB cap, 12 req/min/IP |
| `/api/health` | `GET` | Local server readiness check | `no-store` JSON health status |

## Prompt Engineering & Resilient AI Strategy

- **Strict Server-Side Prompt Assembly** (`api/_lib/geminiHandler.ts`): Clients send only validated telemetry numbers and allowlisted profile enums—never raw prompt strings. Text inputs strip ASCII control characters and `<` / `>` delimiter characters before interpolation, isolating user follow-up questions inside `<user_question>...</user_question>` tags.
- **3-Tier Failover Chain**:
  - **Tier 1 (Primary)**: `@google/genai` (`gemini-4-hydrogen`, `ThinkingLevel.LOW`) using native `responseSchema` structured JSON with a 15-second timeout.
  - **Tier 2 (Fallback 1)**: OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` (overridable via `OPENROUTER_MODEL`) with fast non-thinking parameters (`reasoning.enabled: false`) and a compact minified JSON contract.
  - **Tier 3 (Fallback 2)**: NVIDIA NIM `nvidia/nemotron-3-ultra-550b-a55b` (overridable via `NVIDIA_NIM_MODEL`) using server-side **SSE streaming (`stream: true`)** that ignores `delta.reasoning_content`, retries once without extra kwargs on HTTP `400`/`422`, and automatically fails over on the same `NVIDIA_NIM_API_KEY` to `nvidia/nemotron-3.5-lightning-30b-a3b` if the 550B endpoint stalls or times out.
- **Unconfigured Tier Skipping & Auth Cascade**: Missing provider keys are skipped automatically (deploying with only `NVIDIA_NIM_API_KEY` or `OPENROUTER_API_KEY` works out of the box), and configured tiers cascade on `401`/`403`, `429`, `5xx`, timeouts, or malformed JSON.

## Local Development

### Prerequisites

- **Node.js** `22.x` (pinned in `.nvmrc` and `package.json`)
- **Bun** `>= 1.4` (tracks `bun.lock` for deterministic CI and Vercel builds; standard `npm run` scripts also work)

### Quick Start

```bash
git clone https://github.com/arsinghin/vayumitra-aqi-assistant.git
cd vayumitra-aqi-assistant
cp .env.example .env
bun install
bun run dev
```

Open `http://localhost:3000`. Configure **at least one** server-only AI provider key in `.env` (`GEMINI_API_KEY`, `OPENROUTER_API_KEY`, or `NVIDIA_NIM_API_KEY`) to enable on-demand Action Plans and Follow-Up Q&A. Live AQI monitoring works immediately with zero API keys via Open-Meteo.

### Available Scripts

| Command | Description |
| :--- | :--- |
| `bun run dev` | Starts the Express + Vite full-stack dev server on port 3000 |
| `bun run build` | Builds the production frontend bundle into `dist/` |
| `bun run typecheck` | Runs strict TypeScript type-checking (`tsc --noEmit`) |
| `bun run lint` | Runs strict TypeScript checking + Oxlint across the entire repo |
| `bun run format` | Auto-formats code using Prettier |
| `bun run format:check` | Verifies Prettier formatting without modifying files |
| `bun run check:lockfile` | Optional local check verifying `bun.lock` matches `package.json` |
| `bun run test` | Runs the Vitest unit, API handler, and React component test suite |
| `bun run test:coverage` | Runs Vitest with V8 coverage reporting (`coverage/`) |
| `bun run verify` | Runs full CI parity locally (`format:check`, `lint`, `test`, `build`) |

## Deploying to Vercel

1. Push the repository to GitHub and import it into Vercel (Framework Preset: **Vite**, Build Command: `bun run build`, Output Directory: `dist`, Node.js Version set to **`22.x`** in Vercel Project Settings to match `package.json`). `vercel.json` routes `/api/*` directly to Serverless Functions (`maxDuration: 60` on AI routes) and all non-API routes to `/index.html`.
2. In **Vercel Project Settings → Environment Variables**, add **at least one** server-only AI provider key (never prefix with `VITE_`):
   - `GEMINI_API_KEY` — Google Gemini API key (Tier 1)
   - `OPENROUTER_API_KEY` — OpenRouter API key (Tier 2; optional `OPENROUTER_MODEL`)
   - `NVIDIA_NIM_API_KEY` (or `NVIDIA_API_KEY`) — NVIDIA NIM API key (Tier 3; optional `NVIDIA_NIM_MODEL`)
   - `OPENAQ_API_KEY` (optional) — OpenAQ v3 ground-station API key
3. Deploy. All credentials remain strictly inside Vercel Serverless Functions.

## Project Governance & Community

- **Contributing**: See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, coding standards, Conventional Commits, and PR expectations.
- **Security**: See [SECURITY.md](SECURITY.md) for security guarantees and private vulnerability reporting via GitHub Security Advisories.
- **Code of Conduct**: Participation is governed by [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- **Changelog**: Track releases in [CHANGELOG.md](CHANGELOG.md).

## License

Released under the [MIT License](LICENSE) — Copyright © 2026 `arsinghin`.
