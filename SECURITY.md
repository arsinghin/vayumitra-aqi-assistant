# Security Policy

## Supported Versions

Security updates are applied to the active release on the `main` branch:

| Version | Supported |
| :--- | :---: |
| `1.x` (`main`) | Yes |

## Security Architecture & Guarantees

VayuMitra is designed with defense-in-depth defaults:

- **Zero Browser Secrets**: All AI provider keys (`GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `NVIDIA_NIM_API_KEY`) and optional `OPENAQ_API_KEY` are read strictly inside server-side routes (`/api/*`). Never expose secrets via `VITE_*` variables.
- **Server-Side Prompt Assembly & Input Sanitization**: Clients send validated telemetry figures and allowlisted profile enums—never raw prompt strings. Text fields strip ASCII control characters and `<` / `>` delimiter characters before server-side prompt interpolation.
- **Request Hardening**: Same-origin checks, per-IP sliding-window rate limits, and a 16 KB JSON request body cap protect all API routes.
- **HTTP Security Headers**: Production responses enforce strict `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` headers via `vercel.json` and `server.ts`.

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues.**

Instead, report vulnerabilities privately via GitHub Security Advisories:

- **Private Disclosure**: [https://github.com/arsinghin/vayumitra-aqi-assistant/security/advisories/new](https://github.com/arsinghin/vayumitra-aqi-assistant/security/advisories/new)

Please include:

1. A clear description of the vulnerability and its potential impact.
2. Step-by-step reproduction instructions or a minimal proof of concept.
3. Affected endpoint(s), component(s), or configuration details.

### What to Expect

- **Acknowledgment**: Initial acknowledgment within 3 business days.
- **Triage & Fix**: Confirmed vulnerabilities are prioritized for a patch release on `main`, with credit given to the reporter unless anonymity is requested.
