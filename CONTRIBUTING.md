# Contributing

This is a beta project. Please use GitHub issues for ordinary bug reports or feature proposals; disclose security problems privately.

## Development

1. Extract the current source into a separate tools repository, never a linked project folder.
2. Use Node 22.12+ or maintained Node 24 for desktop tooling, and run `npm ci`.
3. Run `npm test` before and after edits. Browser source can run without dependencies via `npm start`; desktop via `npm run desktop`.
4. Create separate temporary fixture roots. Do not use real source/secrets or cloud account for automated tests.
5. Optional browser setup and platform testing described in [Testing](docs/TESTING.md).
6. Reproduce benchmarks from [Benchmarks](docs/BENCHMARKS.md) when changing the engine.

## Review checklist

- Document change, affected modules, safety semantics, tests and platform limitations.
- Keep engine and UI contracts aligned. Changes to exclusions require legacy/default/matching regression coverage.
- Every write/destructive action needs explicit bounds, validation, race considerations and recovery coverage.
- Keep loopback private and sandbox enabled. Do not add arbitrary command execution or insecure remote access.
- Check keyboard focus, narrow layout and all themes for UI changes; maintain hidden modal scrolling.
- Never claim a driver, provider, installer or platform is supported without validation.
- Attach relevant sanitized logs and reproducible fixtures; redact tokens, real paths and project content.
- Update specifications, runbook, changelog, architecture decisions and benchmark results if affected.

## Git hygiene

Keep node_modules, dist, runtime data, lock files created by the app, secrets, local config, logs, backup/recovery data and binaries out of the source repository. Commit the dependency lockfile. The file `package-lock.json` is a dependency lockfile, not an application state lock. Use separate release artifacts for packages; published artifacts must pass release gates.

For security reports, use a private channel agreed with the owner. See [Security](SECURITY.md).
