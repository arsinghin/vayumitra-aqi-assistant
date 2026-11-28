# Contributing to VayuMitra

Thank you for your interest in contributing to **VayuMitra**! This guide outlines our local setup, engineering standards, commit conventions, and pull request workflow so every contribution is smooth and maintainable.

## Prerequisites

- **Node.js** `22.x` (pinned in `.nvmrc` and `package.json`)
- **Bun** `>= 1.4` (used to maintain `bun.lock` across CI and Vercel)
- At least one server-only AI provider key in `.env` (`GEMINI_API_KEY`, `OPENROUTER_API_KEY`, or `NVIDIA_NIM_API_KEY`) to test on-demand AI Action Plan generation and Q&A locally

## Local Setup

```bash
git clone https://github.com/arsinghin/vayumitra-aqi-assistant.git
cd vayumitra-aqi-assistant
cp .env.example .env
bun install
bun run dev
```

The Express + Vite development server starts on `http://localhost:3000`.

## Engineering Standards

VayuMitra enforces strict production standards across both client (`src/`) and serverless (`api/`) code:

- **Strict TypeScript**: `strict: true`, `noUnusedLocals`, `noUnusedParameters`, zero `any`, zero `@ts-ignore`, and explicit return types on exported functions.
- **Deterministic NAQI Math**: All CPCB Indian NAQI calculations happen deterministically in `src/utils/naqiCalculator.ts`. Never ask an LLM to compute or fabricate AQI numbers, and never replace missing (`null`) pollutant readings with fake zeros.
- **On-Demand AI Execution**: Never trigger AI requests automatically on initial mount or when browsing cities/presets/profiles. AI guidance must only run on explicit user actions.
- **Zero Client Secrets**: Never prefix provider keys with `VITE_`, never commit `.env`, and keep all upstream AI calls strictly inside server-side routes (`/api/*`).
- **Accessibility (WCAG 2.1 AA)**: Maintain semantic landmarks, explicit `<label htmlFor>` associations, `aria-live` / `aria-busy` attributes, keyboard navigation, and non-color-only state cues.
- **No Debug Noise**: Avoid `console.log` statements in production code and handle errors through typed `ServiceError` or explicit error boundaries.

## Verification Checklist

Before opening a pull request, run the full local CI verification suite:

```bash
bun run verify
```

This runs:

1. `bun run check:lockfile` — Frozen lockfile sync check (`bun install --frozen-lockfile`)
2. `bun run format:check` — Prettier formatting check
3. `bun run lint` — Strict TypeScript type-checking (`tsc --noEmit`) + Oxlint
4. `bun run test` — Vitest unit, API handler, and React component test suite
5. `bun run build` — Production Vite bundle build

To auto-format files or inspect coverage locally:

```bash
bun run format
bun run test:coverage
```

## Branch & Commit Conventions

- Create feature or fix branches from `main` (for example, `feat/city-bookmarks` or `fix/openaq-null-co`).
- Follow [Conventional Commits](https://www.conventionalcommits.org/):
  - `feat:` — new user-facing capability
  - `fix:` — bug fix
  - `docs:` — documentation-only updates
  - `test:` — adding or updating automated tests
  - `refactor:` — internal code restructuring with no behavior change
  - `chore:` — tooling, CI, or dependency maintenance

## Pull Request Process

1. Keep pull requests focused on a single logical change.
2. Add or update Vitest unit/component tests covering new logic or bug fixes.
3. Update `README.md`, `.env.example`, or `CHANGELOG.md` if your change alters configuration, API routes, or visible behavior.
4. Fill out the Pull Request template checklist completely and wait for all GitHub Actions CI checks to pass.

## Code of Conduct

All participants are expected to follow our [Code of Conduct](CODE_OF_CONDUCT.md).
