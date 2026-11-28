# Changelog

All notable changes to **VayuMitra** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Open-source governance and engineering suite (`LICENSE`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `CHANGELOG.md`, `.editorconfig`, `.nvmrc`, GitHub Issue & PR templates, Dependabot, and GitHub Actions CI workflow).
- Oxlint TypeScript 7 + React linting configuration (`.oxlintrc.json`) and Prettier formatting rules (`.prettierrc`, `.prettierignore`).
- Vector SVG favicon (`public/favicon.svg`), sticky-header anchor scroll offsets (`scroll-mt-20`), and runtime-validated `localStorage` persistence for city, household profile, and language preferences.
- Expanded Vitest coverage across utility formatters, `safeFetchJson`, `userPreferences`, `/api/air-quality` handler, rendered React components, and end-to-end on-demand workflow integration.

### Changed

- Switched AI Action Plan generation to be strictly on-demand: initial load, town/city search, GPS detection, preset selection, and profile/language updates fetch live AQI telemetry only and wait for an explicit **Generate Action Plan** click.
- Updated top navigation bar to label the section link **Action Plan** (`कार्य योजना`) and conditionally reveal **Indoor Care** (`घर की हवा`) only once an Action Plan has been generated.
- Standardized CI, Vercel builds, Dependabot, and contributor documentation on Bun (`bun.lock`) with Node.js `22.x` pinned and Node.js 24–native GitHub Actions (`actions/checkout@v6`, `actions/setup-node@v6`, `oven-sh/setup-bun@v2`).
- Replaced Express 4 unnamed wildcard routes in `server.ts` with Express 4 & 5 dual-compatible middleware backed by automated server route tests (`server.test.ts`), configured Dependabot to ignore `@types/node` major bumps above Node 22.x, and removed the unused `esbuild` devDependency.
- Unified Express routes onto shared Vercel Serverless API handlers, modularized `api/_lib/geminiHandler.ts` into focused `api/_lib/ai/*` modules, added Vite 8 Rolldown vendor bundle splitting under 500 kB, expanded component/service test coverage with enforced Vitest CI thresholds (75% lines/statements/functions, 65% branches), and tightened TypeScript and Oxlint rules.

## [1.0.0] - 2026-11-27

### Added

- Live pan-India air quality monitoring via Open-Meteo Air Quality and optional OpenAQ v3 ground stations with deterministic CPCB Indian NAQI sub-index calculation and 12-hour IST trajectory chart.
- Pan-India city/town search combobox with debounced geocoding, quick-select metro list, browser geolocation, and four evaluator scenario presets.
- Bilingual English and Hindi (`हिंदी`) interface with WCAG 2.1 AA landmarks, `aria-live` / `aria-busy` announcements, and explicit `Sensor Unavailable` handling when all five pollutant sensors are offline.
- 3-tier resilient server-side AI failover (`Gemini` → `OpenRouter` → `NVIDIA NIM` SSE streaming with fast Lightning backup) powering the Low-Emission Daily Routine Planner, Indoor Air Quality (IAQ) Hacks, Sustainable Alternatives, RWA Community Bulletin, and Context-Aware Follow-Up Q&A.
- Vercel Serverless Functions (`/api/*`) and local Express + Vite dev server with same-origin checks, per-IP rate limiting, 16 KB body caps, and CSP security headers.
