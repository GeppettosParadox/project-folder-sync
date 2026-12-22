# Internal REST API — v0.11
> Baseline v0.11 reference. See [0.12 release validation](RELEASE_VALIDATION.md) for changes and current test/build status.

The API is an internal local UI contract, not a public integration service or stable remotely accessible API. The server binds `127.0.0.1` on a random port and prints a private URL containing a token in the fragment. The browser reads a 64-hex-character token into sessionStorage, then removes it from the URL. Native desktop uses the same service.

## Transport and authentication

- Base URL: `http://127.0.0.1:<port>/api/`; exact Host required.
- All API requests require `Authorization: Bearer <token>`, with constant-time comparison.
- Any supplied Origin must match the service. POST requires exact Origin and `Content-Type: application/json`, body <=65,536 bytes.
- JSON responses use no-store and nosniff. Static routes allow only GET for `/`, `/style.css`, `/ui.js`, `/exclusions.mjs` with restrictive CSP.
- Never publish, proxy or expose the local service to other devices. Do not paste a real token into GitHub issues.

## Endpoints

| Method / path (relative to /api) | Input | Output / conditions |
|---|---|---|
| GET `pairs` | — | pairs array, data directory, platform examples |
| POST `pairs` | Full [configuration](SPECS.md) | 201 project view; canonical roots, overlap and policy validation |
| POST `pairs/:id/settings` | Editable configuration fields | Updated project; idle, not archived; roots unchanged, preview invalidated |
| POST `pairs/:id/archive` | {} | Archived project; idle only; retains files, state, history |
| POST `pairs/:id/start` | kind: preview/once/watch, planId required for once/watch | Project view immediately after task launch; poll pairs for completion |
| POST `pairs/:id/stop` | {} | Status update; stop request, not a force kill; analytics cannot be stopped this way |
| GET `pairs/:id/review` | filter, q, page | id, actionable, counts, total, page, rows (100/page) |
| GET `pairs/:id/compare` | rel, planId | Current reviewed conflict diff; supported flag / reason; idle and current plan only |
| POST `pairs/:id/resolve` | rel, planId, winner: local/cloud | Project view; revalidate exact fingerprint, eligible conflict only, invalidates preview |
| POST `pairs/:id/path-change` | rel, planId, action: rename/remove | Project view; guarded approval, invalidates preview |
| GET `pairs/:id/analytics` | — | measuredAt, local/cloud metrics, maxEntries, unit; idle non-archived; may take time |
| GET `pairs/:id/history` | q, kind, page | total, page, rows of journal events; archived links supported |
| GET `pairs/:id/backups` | q, side, page | total, page, rows, warningCount/warnings when available |
| POST `pairs/:id/recover` | backupId | path, rel, bytes, hash, verifiedAgainstOriginal; creates separate recovered copy; archived links supported |
| GET `appearance` | — | theme, density, textScale, accent (defaults if no file) |
| POST `appearance` | All four appearance enum fields | Validated saved preferences |

Project IDs are locally generated UUIDs. Review rows expose relative path `rel`, action, local/drive/base hashes or null, reason, and optional newRel/side for reviewed path changes. Filters: all, to-local, to-drive, review, conflict, missing, blocked, rename, remove (equal/rename-target excluded from displayed results). Page starts at 1. History filter kind: all/change/review/error/info; backups side: all/local/cloud/unknown.

Project view includes ID, persisted config, status (idle/previewing/syncing/watching/stopping/analyzing), counts, last, recent events, previewed, error, journalError, previewId and reviewId. An observed plan can remain available after apply but is not actionable. Status and counts are not proof of cloud upload. Watch is not resumed after restart.

Appearance fields: theme dark/light/system; density compact/comfortable/spacious; textScale string 90/100/110/125; accent blue/cyan/violet.

## Example client

For local development only, read the private URL from your own running session. Use only disposable fixtures. The UI calls the equivalent of:
```js
const response = await fetch('/api/pairs', {
  headers: { Authorization: 'Bearer ' + token }
});
const { pairs } = await response.json();
// Preview a selected link (no linked project file writes).
await fetch('/api/pairs/' + pairs[0].id + '/start', {
  method: 'POST',
  headers: {
    Authorization: 'Bearer ' + token,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({kind: 'preview'})
});
```
Browser origin is supplied by the browser for the same-origin POST. Poll `pairs` until status idle, then inspect review and obtain the actual current previewId before apply. Do not substitute a fabricated plan ID or reuse an old ID.

## Status codes

| Code | Meaning |
|---|---|
| 200 | Successful request / task accepted |
| 201 | Link created |
| 400 | Data validation, stale preview, busy project or operation failure; read error string |
| 401 | Missing/invalid session token; reopen private URL |
| 403 | Invalid host/origin or POST content type |
| 404 | Unknown route or unsupported method for route |
| 413 | Body too large |

Errors are JSON `{"error":"..."}` where possible. The API exposes local paths and status messages to authenticated local users; redact them for support. It does not implement request versioning, TLS, remote accounts, general file reading or arbitrary command execution.
