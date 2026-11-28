## Summary

<!-- Briefly describe what this pull request changes and why. -->

## Type of Change

- [ ] Bug fix (non-breaking change fixing an issue)
- [ ] Feature (non-breaking change adding functionality)
- [ ] Refactor / Performance improvement
- [ ] Documentation / Governance / CI update
- [ ] Breaking change

## Related Issues

<!-- Link related issues, e.g., Fixes #12 -->

## Verification Checklist

- [ ] `bun run check:lockfile` passes (`bun.lock` is synced with `package.json`)
- [ ] `bun run format:check` passes
- [ ] `bun run lint` passes (`tsc --noEmit` + Oxlint)
- [ ] `bun run test` passes (and new tests were added for new behavior or bug fixes)
- [ ] `bun run build` succeeds cleanly
- [ ] Zero secrets or `VITE_`-prefixed API keys introduced
- [ ] Documentation (`README.md`, `CHANGELOG.md`, `.env.example`) updated if applicable
