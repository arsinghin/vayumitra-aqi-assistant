# VayuMitra — Urban Air Quality Assistant

VayuMitra is a production-grade, accessible React + TypeScript web application built for Indian families, commuters, seniors, and Resident Welfare Associations (RWAs) to turn real-time Indian air quality readings into practical, low-emission daily decisions.

## System Architecture & Data Flow

```
┌────────────────────────────────────────────────────────────────────────────┐
│  React 19 + TypeScript SPA (src/) — ZERO Browser API Keys / ZERO Secrets  │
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

- **Null-Sensor Resilience:** Missing or non-finite pollutant fields return `null` (rendered cleanly as `—` / `Not reported`, never `NaN` or `0`). If all five sensors are offline simultaneously (`hasValidReading: false`), VayuMitra displays a neutral **Sensor Unavailable** badge rather than a misleading `0 Good` score.
- **6 CPCB Bands:** `0–50` Good · `51–100` Satisfactory · `101–200` Moderate · `201–300` Poor · `301–400` Very Poor · `401–500` Severe.

## API Endpoints & Data Sources

| Route | Method | Upstream Source | Caching & Protection |
| :--- | :---: | :--- | :--- |
| `/api/air-quality` | `GET` | `https://air-quality-api.open-meteo.com/v1/air-quality` + optional `https://api.openaq.org/v3/locations` | Coordinate validation, `s-maxage=300`, 60 req/min/IP |
| `/api/cities` | `GET` | `https://geocoding-api.open-meteo.com/v1/search?countryCode=IN` | Query sanitization (`2..60` chars), `s-maxage=86400`, 60 req/min/IP |
| `/api/recommendations` | `POST` | 3-tier AI chain (Gemini → OpenRouter → NVIDIA NIM) | Structured payload schema, 16 KB cap, 12 req/min/IP |
| `/api/ask` | `POST` | 3-tier AI chain (Gemini → OpenRouter → NVIDIA NIM) | Delimiter-hardened Q&A (`3..300` chars), 16 KB cap, 12 req/min/IP |
| `/api/health` | `GET` | Local server readiness check | `no-store` JSON health status |

## Prompt Engineering & Resilient AI Strategy (`api/_lib/geminiHandler.ts`)

- **Strict Server-Side Prompt Assembly:** Clients send only validated telemetry numbers and allowlisted profile enums—never raw `prompt` strings. All text inputs strip ASCII control characters and `<`/`>` delimiter characters before interpolation, isolating user follow-up questions inside `<user_question>...</user_question>` tags.
- **Structured JSON Schema & Concise Token Budget:**
  - **Tier 1 (Primary):** `@google/genai` (`gemini-4-hydrogen`, `ThinkingLevel.LOW`) using native `responseSchema` structured JSON with a 15-second timeout.
  - **Tier 2 (Fallback 1):** OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` (overridable via `OPENROUTER_MODEL`) with fast non-thinking parameters (`reasoning.enabled: false`) and a compact minified JSON contract.
  - **Tier 3 (Fallback 2):** NVIDIA NIM `nvidia/nemotron-3-ultra-550b-a55b` (overridable via `NVIDIA_NIM_MODEL`) using server-side **SSE streaming (`stream: true`)** that ignores `delta.reasoning_content`, retries once without extra kwargs on HTTP `400`/`422`, and automatically fails over on the same `NVIDIA_NIM_API_KEY` to `nvidia/nemotron-3.5-lightning-30b-a3b` if the 550B endpoint stalls or times out.
- **Unconfigured Tier Skipping & Auth Cascade:** Missing provider keys are skipped automatically (deploying with only `NVIDIA_NIM_API_KEY` or `OPENROUTER_API_KEY` works out of the box), and configured tiers cascade on `401`/`403`, `429`, `5xx`, timeouts, or malformed JSON.
- **3 Actionable Guidance Pillars:** Morning/Afternoon/Evening Low-Emission Routine Planner (commute shifts + trip-chaining), Indoor Air Quality (IAQ) Action Hacks explicitly conditioned on HEPA air purifier ownership (purifier scheduling, ventilation windows, draft sealing, wet mopping, indoor plants), and Sustainable Alternatives with quantified *Why & Direct Impact* justifications—plus a shareable RWA Smog Bulletin and bilingual English / Hindi (हिंदी) UI.

## Accessibility & Performance

- **WCAG 2.1 AA:** Semantic HTML5 landmarks (`<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`), skip-to-content link, explicit `<label htmlFor>` bindings, `aria-live="polite"` regions, `aria-busy` on every loading/refreshing container, `Escape` dismissal on the city combobox, and icon + text indicators alongside every color badge.
- **Caching & Memoization:** Bounded 50-entry LRU caches with 15-minute TTLs on both AQI telemetry and 10-point AQI bucketed AI guidance, `AbortController` request cancellation across all hooks, 280ms debounced city search, and `React.memo` on all major workspace sections.

## Deploying to Vercel

1. Push the repository to GitHub and import it into Vercel (Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`). `vercel.json` routes `/api/*` directly to Serverless Functions (`maxDuration: 60` on AI routes) and all non-API routes to `/index.html`.
2. In **Vercel Project Settings → Environment Variables**, add **at least one** server-only AI provider key (never prefix with `VITE_`):
   - `GEMINI_API_KEY` — Google Gemini API key (Tier 1)
   - `OPENROUTER_API_KEY` — OpenRouter API key (Tier 2; optional `OPENROUTER_MODEL`)
   - `NVIDIA_NIM_API_KEY` (or `NVIDIA_API_KEY`) — NVIDIA NIM API key (Tier 3; optional `NVIDIA_NIM_MODEL`)
   - `OPENAQ_API_KEY` (optional) — OpenAQ v3 ground-station API key
3. Deploy. All credentials remain strictly inside Vercel Serverless Functions.

## Local Development & Verification

1. Copy `.env.example` to `.env` and configure at least one AI provider key (`GEMINI_API_KEY`, `OPENROUTER_API_KEY`, or `NVIDIA_NIM_API_KEY`).
2. Install dependencies: `npm install`
3. Start the full-stack dev server on port 3000: `npm run dev`
4. Run the Vitest unit test suite: `npm test`
5. Run strict TypeScript type-check & production build: `npm run lint && npm run build`
