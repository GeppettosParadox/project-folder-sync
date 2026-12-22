# Security and privacy policy (development preview)

## Scope and reporting

Project Folder Sync v0.12 beta is a local developer utility, not a hardened storage system or an audited security product. There is no published support commitment or security contact specified. Use the repository Security tab and private vulnerability reporting when enabled. Otherwise arrange a private contact with the maintainer before sharing sensitive details. Do not include real credentials, session URLs, customer code, full private file paths or backups in public issues. Reproduce with disposable files.

## Trust model and controls

| Risk | Implemented control | Residual risk |
|---|---|---|
| Remote unauthorized management request | loopback bind, random 32-byte bearer secret, Host/Origin checks, JSON POST and static allowlist, no-store/CSP | Local user-level software may access data or token; never proxy to LAN |
| Renderer compromise | Electron sandbox, context isolation, Node integration disabled, popup/navigation restriction, external request blocking | Native wrapper not independently audited or run-tested; engine uses user's privileges |
| Overlapping roots | canonical root and overlap checks, path validation | filesystem races/mount changes remain possible; external writers outside locking domain |
| Copying secrets | opt-in exclusion catalog and warning for unchecked recommended secret rules | heuristic only; other filenames/content can contain secrets; backups may include sensitive bytes |
| Conflicting versions / overwrite | shared baseline, fingerprint revalidation, per-copy hash and verified replacement backup | partial pass, crash/race risks; provider can independently overwrite paths |
| Deletion / rename | explicit reviewed eligibility and verified backup, no automatic deletions | manually approved cloud-side changes may propagate to other devices; no tombstone |
| Tampered recovery | verify recorded SHA-256 on export, reject mismatches | local metadata attacker with same-user access is outside integrity trust boundary; legacy originals unverifiable |
| Resource growth | bounded journal, bounded diff/analytics | full sync scans unbounded; backups/recovered files unbounded; large projects can exhaust space or memory |
| Application lifecycle | exclusive manager/per-config locks, native single-instance lock, graceful close | stale lock after crash; PID reuse; no automatic stale-lock ownership recovery |
| Software supply chain | pinned top-level dev dependencies and lockfile; no third-party runtime dependencies for browser mode | unsigned desktop build, no completed dependency/security audit, no automatic update |

## Data handling

Config, hashes, paths, activity, backup contents and recovered copies stay under local application data. The app writes included files to the linked cloud-managed folder; the user's provider can upload those files. No app telemetry collection or remote management API is implemented. Backups are not encrypted by the app; use OS permissions, disk encryption and independent secure backup practices. Storage report counts logical bytes, not actual cloud quota. Secret exclusions cannot guarantee sensitive content is never synchronized.

The loopback URL contains a temporarily valid session token and may be printed to the terminal. Do not share it or log it. Treat API responses and backup files as sensitive. The local API uses HTTP, not TLS; it is designed solely for the local machine. Token/session is ephemeral and is not a multi-user authentication system.

## Safe operational practices

- Run as an ordinary account; do not run as administrator solely to fix access or packaging warnings.
- Use separate test roots and independent backups; do not sync an entire user profile, volume, or confidential app state.
- Inspect preview before apply; do not use project roots under app source/config storage.
- Do not force-stop sync during an active copy or delete a live lock file.
- Do not automatically purge cloud copies of exclusions; evaluate versions and provider behavior first.
- Never expose the service outside loopback or add generic shell execution/privileged renderer IPC.
- Source build and Windows unpacked distribution are for testing, not a signed public release; do not disable endpoint security to open it.

## Release gates

Threat model review, dependency audit, Electron/runtime patch policy, signing/notarization, independent validation of data loss and crash recovery, symlink/junction and case tests on actual OS, adversarial concurrent filesystem tests, native runtime tests and provider compatibility checks. Establish responsible disclosure contact and supported version policy before general distribution.
