# Architecture — v0.11
> Baseline v0.11 reference. See [0.12 release validation](RELEASE_VALIDATION.md) for changes and current test/build status.

## Context and boundaries

The system is single-device and local-first. Each link is a pair of existing filesystem paths. A cloud-provider desktop client (outside the application boundary) is responsible for transferring the cloud-side folder to/from its service. Project Folder Sync never asserts that a copied file was remotely uploaded, and does not contact cloud provider APIs.

```mermaid
flowchart LR
  U[Developer] --> UI[Responsive HTML CSS JS console]
  E[Electron main / native shell] --> UI
  E --> API[Node loopback HTTP API]
  UI <-->|Bearer token; JSON| API
  API --> M[Project manager]
  M --> S[Sync engine]
  S <--> L[Local working folder]
  S <--> C[Cloud-managed folder]
  C <-->|Provider-controlled sync| P[Cloud client and remote service]
  M --> A[Diff / analytics / recovery / journal]
  A --> D[(Private local state)]
  S --> D
```

The CLI uses the same engine without the management service. It does not implement the UI's persisted journal or exact reviewed-plan gate.

## Component map

| Module | Responsibility |
|---|---|
| `desktop/main.mjs` | Single desktop instance, sandboxed BrowserWindow, native menus, tray, service start/stop, separate window preferences |
| `desktop/window-state.mjs` | Recover normal window bounds inside connected display work area; restore maximized preference |
| `app.mjs` | Loopback API, session auth, project config and lifecycle, plans, coordination, locks |
| `sync.mjs` | Canonical path validation, recursive hashing, baseline decisions, plans, verified file backups/copies, explicit conflict/path changes, CLI |
| `web/exclusions.mjs` | 53 rule catalog; normalization and shared match semantics |
| `web/ui.js` | Rendering, API client, dialogs, settings, search, review and confirmation flows |
| `web/index.html / style.css` | Accessible-oriented native controls and dialogs, Command Carbon styling and responsive layout |
| `appearance.mjs` | Validated theme/density/scale/accent enum |
| `diff.mjs` | Reviewed text read and deterministic bounded line LCS |
| `analytics.mjs` | Metadata-only file accounting, category inheritance and partial result flags |
| `journal.mjs` | Per-project JSONL history and rotation |
| `recovery.mjs` | Backup manifests, legacy discovery and verified separate recovery copies |
| `platform.mjs` | OS-specific data paths, browser launch commands, examples |

## Sync algorithm

The engine scans both roots sequentially, ignores excluded entries, and hashes included ordinary files with SHA-256. It checks file metadata before and after reading. Case-folded path collisions and file/directory conflicts are blocked. It builds a sorted union of paths found in either tree or the last shared baseline. A baseline maps relative file paths to the hash of the last known common content.

Let `L` and `C` be the observed local and cloud hashes (null means absent), and `B` be the baseline hash (undefined means untracked).

| Condition, evaluated in order | Result |
|---|---|
| Unsafe path collision | blocked |
| L equals C | equal; if both absent, remove baseline entry on apply |
| B undefined, L absent | to-local |
| B undefined, C absent | to-drive |
| B undefined, both differ | conflict |
| B exists, one side absent | missing |
| B exists, L equals B | to-local |
| B exists, C equals B | to-drive |
| B exists, neither equals B and they differ | conflict |

A missing tracked path with unchanged surviving content can be refined to a unique same-content rename candidate or an opt-in reviewed removal. Duplicate hashes, changed survivors, case-only renames, colliding old/new paths and ambiguous candidates do not establish a safe rename. Rename target rows are held rather than auto-copied when paired. Disabling rename detection falls back to ordinary new-file/missing behavior.

```mermaid
sequenceDiagram
 participant UI as Console
 participant M as Manager
 participant S as Engine
 participant F as Filesystem
 UI->>M: Start preview
 M->>S: loadConfig + loadState + buildPlan
 S->>F: Scan and hash both trees
 S-->>M: Rows, counts, SHA-256 fingerprint
 M-->>UI: Session plan ID / review
 UI->>M: Start once or watch with approved planId
 M->>S: Rescan and compare expected fingerprint
 alt Fingerprint changed
   S-->>UI: Reject; preview again
 else Fingerprint matches
   loop Each eligible copy
     S->>F: Verify source and destination
     S->>F: Stage copy, verify, backup replaced version
     S->>F: Exclusive create or replace, verify
     S->>F: Checkpoint baseline
   end
   S-->>M: Counts and new observed plan
 end
```

The fingerprint covers rows, directory namespace, baseline-bearing rows and path-review flags. Changing configuration invalidates the session plan. Plan IDs are not persisted. Watch checks the first approved fingerprint, then periodically builds fresh plans and copies eligible rows; unresolved conflicts and missing paths are not assigned automatic winners. Interval is a post-pass wait, not a guaranteed latency from an edit.

The engine uses exclusive file creation for new destination files, adjacent staging for copies, verified destination backups before replacement, and a temporary-file/rename baseline checkpoint. It checkpoints after each copy plus at pass end. A multi-file pass is **not transactional**: an interrupted apply can have earlier copies committed; filesystem/provider races, power failure and in-place external modifications are not eliminated. No durable deletion tombstones or atomic multi-device coordination exist.

## Persistent state

Application data location (historical internal Folder Sync name retained):
- Windows: `%LOCALAPPDATA%\ProjectSync`
- macOS: `~/Library/Application Support/ProjectSync`
- Linux: `$XDG_DATA_HOME/ProjectSync` or `~/.local/share/ProjectSync`
- Legacy path, if present: the earlier platform path returned by `platform.mjs`; no automatic migration.

```text
ProjectSync/
  app.lock                        # exclusive management lock; PID text
  appearance.json                 # validated device settings
  <project-uuid>/
    config.json                   # canonical paths, flags, exclusions, interval
    activity.jsonl                # active JSONL journal
    activity.1.jsonl              # rotated
    activity.2.jsonl
    .project-sync-state/
      run.lock                    # per-pair apply/preview lock
      state.json                  # version:1, local, drive, files:{path:hash}
      backups/<backup-uuid>/<relative-path>
      backup-index/<backup-uuid>.json
      recovered/<recovery-uuid>/<relative-path>
```

The journal retains three approximately 4 MiB segments. A backup manifest includes version, backup ID, relative path, side, reason, timestamp, SHA-256 and byte count. Legacy backups lack an original checksum. Recovery never writes directly to the roots. Backups/recovered copies are not automatically pruned. Electron window state is in its separate `userData/window-state.json`, with normal bounds and maximized flag. Ephemeral state includes plan ID, service port and token, current counts, task status and recent events. Restart loads config and recent persisted journal but requires a new preview. Watch does not automatically resume.

## Lifecycle

```mermaid
stateDiagram-v2
 [*] --> Idle
 Idle --> Previewing: preview
 Previewing --> Idle: complete or error
 Idle --> Syncing: approved once / manual change / recovery
 Syncing --> Idle: complete or error
 Idle --> Watching: approved watch
 Watching --> Stopping: stop
 Stopping --> Idle: pass finishes
 Watching --> Idle: initial plan fails
 Idle --> Analyzing: measure
 Analyzing --> Idle: complete or error
 Idle --> Archived: archive
```

Archiving is a saved flag, not a task status. Editing and archiving are gated on idle status; settings clear the current plan. Manager mutation guard serializes config edits; distinct pair tasks can run independently. Exclusive app lock prevents concurrent manager instances on the same data directory, and per-project run locks cover manager preview/apply and manual path changes. The standalone CLI apply uses its own per-config lock; do not run a separate CLI against the same roots using another configuration. Status labels are application observations, not a cloud-client status API.

## Security and failure boundaries

The management server uses a random 32-byte session token, loopback interface and ephemeral port; Host/Origin checks, constant-time bearer comparison, explicit static-asset allowlist and CSP. POST requires matching origin and JSON content type. Electron uses a separate session, sandbox/context isolation, no renderer Node integration, denies popup/navigation outside its app, restricts outgoing requests and permits only same-origin sanitized clipboard writes. The process accesses files with the user's operating-system permissions; it is not a privileged OS sandbox for the engine. See [Security](../SECURITY.md).

## Performance model

Let F be included file count, B total included logical bytes across both roots, P the number of union paths and D the number of directories. Scan/hash costs scale with F and B; sorting union paths is approximately O(P log P), plus path/collision and rule matching. Metadata maps/rows/baseline consume memory proportional to the enumerated namespace (plus path lengths). Apply rereads/hashes data, writes staging/destination/backup bytes and serializes the entire state after each copy; many updates incur substantial repeated state serialization. Analytics traverses excluded trees for metadata, unlike sync scan, up to bounded entry/depth limits. Text comparison has bounded O(mn) time and table memory in line counts. No fixed throughput/SLA is claimed.

## Deployment and scope

Current source packages Electron 45.8.2 and electron-builder 26.18.0 as dev dependencies. The browser service runs without third-party runtime dependencies; the desktop distribution bundles Electron. A Windows x64 unpacked GUI executable was created and its ASAR content verified. The NSIS setup build failed because Wine was absent; native launch was blocked by environment restrictions. CI definitions exist but cross-platform results are not verified. The current frontend is HTML/CSS/JS; no React/TypeScript implementation, native cloud file provider, distributed locking or production installer is claimed.
