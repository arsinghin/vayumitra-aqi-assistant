# VayuMitra — Urban Air Quality Assistant

VayuMitra is a production-grade, accessible React + TypeScript web application built for Indian families, commuters, seniors, and Resident Welfare Associations (RWAs) to turn real-time Indian air quality readings into practical, low-emission daily decisions.

## Architecture & Security Boundary

- **Strict Frontend / Backend Secret Isolation (Zero `VITE_*` Secrets)**:
  - The Vite React frontend (`src/`) contains **zero** API keys, never uses `localStorage` for secrets, and never imports `@google/genai` or calls credentialed third-party APIs directly.
  - All external API calls run exclusively inside isolated server endpoints (`/api/air-quality`, `/api/cities`, `/api/recommendations`, `/api/ask`, `/api/health`), deployed as **Vercel Serverless Functions** in production and mounted via the local Express dev server (`server.ts`) during development.
  - Every API route enforces same-origin verification, per-IP sliding-window rate limits, strict 16 KB JSON body limits on `POST` endpoints, security response headers, and a strict `/api/*` JSON 404/405 boundary.
- **Live Telemetry & Pan-India City Search (Zero Fabricated Numbers)**:
  - **Primary AQI (Zero-Key, Always-On):** [Open-Meteo Air Quality API](https://air-quality-api.open-meteo.com/v1/air-quality) queried server-side by validated Indian city coordinates (or browser Geolocation) for real-time PM2.5, PM10, NO₂, CO, O₃, and a 12-hour IST trajectory.
  - **Pan-India City Search (`/api/cities`):** [Open-Meteo Geocoding API](https://geocoding-api.open-meteo.com/v1/search) filtered strictly to `countryCode=IN` for live lookup of any Indian city or town (such as Kochi, Shimla, or Coimbatore).
  - **Optional Enhanced Ground-Station Feed:** [OpenAQ v3 API](https://api.openaq.org/v3/locations) automatically blended server-side whenever the server-only `OPENAQ_API_KEY` environment variable is set.
  - **Deterministic CPCB NAQI Calculator (`src/utils/naqiCalculator.ts`):** Pure math implementing official Central Pollution Control Board (CPCB) sub-index breakpoints and 6 Indian NAQI bands (`Good`, `Satisfactory`, `Moderate`, `Poor`, `Very Poor`, `Severe`).
- **Server-Side AI Guidance & 3-Tier Failover Engine (`api/_lib/geminiHandler.ts`)**:
  - Builds all prompts strictly server-side from validated structured telemetry and allowlisted household profile enums (rejecting arbitrary raw `prompt` payloads and isolating follow-up user questions inside `<user_question>...</user_question>` delimiters).
  - **Tier 1 (Primary):** `@google/genai` (`gemini-4-hydrogen`, `ThinkingLevel.LOW`) with strict structured JSON (`responseSchema`) and 15s timeout.
  - **Tier 2 (Fallback 1 on quota `429` / transient outages):** OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` (overridable via `OPENROUTER_MODEL`) running in fast non-thinking mode (`reasoning.enabled: false`).
  - **Tier 3 (Fallback 2 on quota `429` / transient outages):** NVIDIA NIM `nvidia/nemotron-3-ultra-550b-a55b` (overridable via `NVIDIA_NIM_MODEL`) running in fast non-thinking mode (`chat_template_kwargs.enable_thinking: false`).
  - Generates a Morning/Afternoon/Evening Low-Emission Routine Planner, Indoor Air Quality (IAQ) Action Hacks tailored explicitly to air purifier ownership, Sustainable Alternatives with quantified *Why & Direct Impact* metrics, a shareable Community/RWA Smog Bulletin, and context-aware Follow-Up Q&A in English or Hindi (हिंदी).
- **Efficiency & Caching**:
  - Bounded in-memory 15-minute TTL cache (`Date.now()`) per city on the client + `Cache-Control: s-maxage=300` on `/api/air-quality` and `s-maxage=86400` on `/api/cities`.
  - Bounded in-memory AI deduplication cache with 15-minute TTL keyed by `city + NAQI_category + 10-point_AQI_bucket + profile_hash + language` so switching between evaluator presets is instant while meaningful AQI shifts refresh advice cleanly.
  - `AbortController` request cancellation across all hooks (`useAirQuality`, `useRecommendations`, `useCitySearch`) and 280ms debounced city search.
- **Accessibility (WCAG 2.1 AA)**:
  - Semantic HTML5 landmarks (`<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`), skip-to-content link, `:focus-visible` rings, explicit `<label>` bindings on every form control, `aria-live="polite"` regions on live telemetry and AI containers, `role="status"` skeletons, and color + icon + text status indicators.

## Deploying to Vercel

1. Push the repository to GitHub and import it into Vercel (Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`). `vercel.json` routes `/api/*` directly to Serverless Functions and all non-API routes to `/index.html`.
2. In **Vercel Project Settings → Environment Variables**, add **at least one** server-only AI provider key (do **not** prefix with `VITE_`; unconfigured tiers are skipped automatically):
   - `GEMINI_API_KEY` — Google Gemini API key (Tier 1 primary)
   - `OPENROUTER_API_KEY` — OpenRouter API key for NVIDIA Nemotron 3 Ultra (Tier 2; optional `OPENROUTER_MODEL` override)
   - `NVIDIA_NIM_API_KEY` (or `NVIDIA_API_KEY`) — NVIDIA NIM API key for NVIDIA Nemotron 3 Ultra (Tier 3; optional `NVIDIA_NIM_MODEL` override)
   - `OPENAQ_API_KEY` (optional) — OpenAQ v3 API key for ground-station readings
3. Deploy! All credentials remain strictly inside Vercel Serverless Functions and never appear in the browser bundle.

## Local Development & Testing

1. Copy `.env.example` to `.env` and set at least one of `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, or `NVIDIA_NIM_API_KEY` (plus optional `OPENAQ_API_KEY`).
2. Install dependencies: `npm install`
3. Start local full-stack server on port 3000: `npm run dev`
4. Run Vitest unit test suite: `npm test`
5. Type-check & production build: `npm run lint && npm run build`
