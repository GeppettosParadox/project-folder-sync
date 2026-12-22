# Technical and product specifications — v0.11
> Baseline v0.11 reference. See [0.12 release validation](RELEASE_VALIDATION.md) for changes and current test/build status.

Status terms: **Implemented** means source implements behavior; **Core tested** means covered in automated Linux tests; **Runtime pending** means platform/UI/provider acceptance remains open. This is not a production SLA.

## Functional requirements

| ID | Requirement | Implementation / acceptance |
|---|---|---|
| FR-01 | Link two absolute, existing directories outside app source and state; reject overlaps and volume roots | Implemented, core tested |
| FR-02 | Support independent saved project links and archive without deleting linked data | Implemented, core tested |
| FR-03 | Select local/cloud storage modes independently | Mirror implemented; local Stream blocked; cloud Stream requires consent for full reads; core tested |
| FR-04 | Provide 53 individually selectable exclusions, group/select/clear/recommended controls and custom literal names | Implemented, core tested; rendered interaction pending |
| FR-05 | Dry preview identifies matching, directional, conflict, missing, blocked and reviewable path changes without writing project files | Implemented, core tested |
| FR-06 | Apply requires current approved plan ID and matching fingerprint in manager UI/API | Implemented, core tested; CLI has fresh scan instead |
| FR-07 | Watch repeatedly executes eligible copies after initial approved pass; stop waits for in-flight work | Implemented, core tested |
| FR-08 | Resolve a reviewed two-file conflict from chosen side only; verify backup before overwrite | Implemented, core tested |
| FR-09 | Compare valid reviewed UTF-8 file versions with side-by-side line diff | Implemented, core tested; no auto merge |
| FR-10 | Infer only uniquely eligible identical-content renames; require individual approval | Implemented, core tested |
| FR-11 | Removal is manual, opt-in, unchanged survivor only; verify recovery before staged deletion | Implemented, core tested |
| FR-12 | Persist activity with filters and pagination; recover separately without replacing any synced file | Implemented, core tested |
| FR-13 | Measure included/excluded logical bytes and file counts without opening file contents | Implemented, core tested |
| FR-14 | Preserve appearance across application restarts | Implemented; API persistence core tested, UI pending |
| FR-15 | Resizable desktop window, tray, explicit quit, clamped saved geometry | Implemented; window geometry unit tested, native runtime pending |
| FR-16 | Hide scrollbars only in modals and nested review/diff results, retain native scrolling and keyboard focus | CSS/optional test implemented; browser and desktop runtime pending |

## Configuration schema

Example management configuration (JSON; paths illustrative only):

```json
{
  "name": "Frontend demo",
  "local": "C:\\Development\\Demo",
  "drive": "C:\\CloudStorage\\Demo",
  "localMode": "mirror",
  "driveMode": "mirror",
  "allowHydration": false,
  "intervalSeconds": 10,
  "detectRenames": true,
  "allowRemovals": false,
  "builtInExclusions": ["node-modules", "dist", "env", "env-variants"],
  "excludeDirectories": [],
  "excludeFiles": []
}
```

| Field | Contract |
|---|---|
| name | Trimmed string, 1–100 chars |
| local, drive | Existing absolute canonical directory roots; immutable through settings; archive and relink to change |
| localMode, driveMode | mirror or stream |
| allowHydration | Only literal true authorizes content-read scans on cloud Stream |
| intervalSeconds | Manager: integer 2–3,600 seconds. Standalone engine CLI: finite 2–86,400 seconds; default 10 |
| detectRenames | Boolean, defaults true |
| allowRemovals | Boolean, defaults false |
| builtInExclusions | Unique valid catalog IDs; omitted on legacy CLI/old config → legacy policy; explicit empty array disables selectable built-ins; edit omission preserves previous selection |
| excludeDirectories / excludeFiles | Optional arrays of simple names; management maximum 200 entries each, 255 chars per entry; no slash, backslash, dot or dot-dot names; matches case-insensitively |
| canonicalRoots / archived | Manager-owned persisted flags, not user settings |

New links created by the UI select recommended rules. Direct API callers must send an explicit recommended list if they want those defaults; an omitted catalog field falls back to legacy rules. The example above is deliberately abbreviated, **not** a recommended complete secrets policy.

## Exclusion semantics

The catalog is defined in `web/exclusions.mjs`. Rules match entry names at all depths, case-insensitively, in both directions. Directory rules skip recursion. Suffix and prefix rules are limited catalog patterns, not arbitrary user glob syntax. Custom exact directory and file names are additive. Internal names beginning `.project-sync-tmp-` always remain excluded. Existing copies of excluded files remain untouched; re-enabling a rule never purges them.

| Category | Count | Examples |
|---|---:|---|
| Dependencies | 7 | node_modules, .venv, venv, vendor, packages, Pods |
| Build outputs | 11 | dist, build, .next, coverage, target, bin |
| Caches and temporary files | 15 | .cache, .turbo, .vite, __pycache__, *.log, *.tmp |
| Secrets and credentials | 14 | .env, .env.*, *.pem, credentials.json, .ssh |
| Version control and system | 6 | .git, .svn, .hg, .DS_Store, Thumbs.db |
| Total | 53 | 29 recommended, 19 legacy |

`.env.example` is separately selectable and excepted from the `.env.*` rule. Some optional patterns can conceal legitimate source (packages, vendor, bin) or config (.npmrc); review before choosing them. Filename heuristics do not detect secrets embedded in other files.

## Limits and constraints

| Subsystem | Limit / current policy |
|---|---|
| REST POST body | 65,536 bytes, matching origin and JSON content type |
| Review/activity/recovery UI pagination | 100 rows per page; query strings capped to 500 chars in manager |
| Text diff | Valid UTF-8, <=128 KiB and <=1,200 lines **per side**; rejects binary/control char files; no merge |
| Analytics | 100,000 entries per endpoint, depth threshold 100; flags partial on skipped/error/limited result |
| Activity | Three approximately 4 MiB JSONL files per project; record message truncated to 16,000 chars; recent manager view up to 200 events |
| Backup catalog warnings | First 20 warnings and total count |
| Backup retention | Unbounded, no auto pruning |
| Full scan | No explicit file-count/byte/depth limit for sync scan; sequential content hashing |
| Desktop data | Same sync data as browser; separate Electron window state |
| Desktop window | Configured min width 360 DIP, min height 300 DIP; normal bounds clamped to connected work area in helper; display/WM behavior pending |
| UI scale | 90/100/110/125% text scale, browser/Electron zoom distinct |
| Mobile | Not implemented |

## Safety invariants and non-functional requirements

- No automatic deletion, rename propagation or conflict winner. Manual path changes require a reviewed eligible path and verified backup; no directory removal.
- No overlap of active managed roots, source or app state. Case/type collisions held; non-excluded link/junction/special files stop the scan. Avoid adversarial filesystem writers; checks do not eliminate all races.
- No provider API, arbitrary filesystem browsing endpoint, remote web exposure or embedded cloud credentials. HTTP on loopback only; session token private.
- Apply uses full scan and content checks, not timestamp-only heuristics. Source changes invalidate/reject a copy; partial progress remains possible.
- All significant operations provide state/error feedback; exact copy confirmation, backup provenance and recovery location should be visible to users.
- Controls should be keyboard operable, semantic status labels not color-only, dialog navigation preserved while scrolling hidden. Formal WCAG audit pending.
- Production requirements not yet met: signed installers, native GUI acceptance, verified cloud availability semantics, durable crash recovery, independent backup strategy, large-tree stress tests and backup retention.

## Acceptance criteria for next release

1. Windows 11 and supported Windows 10 configurations actually launch desktop; test x64 first, separate ARM64 if provided.
2. Core suite passes on Windows/macOS/Linux with supported Node versions; desktop packaging runs on native hosts.
3. Responsive UI tested at 320, 390, 650, 900, 1200, 1440 and 1920 CSS px; 90–125% text scale, browser zoom, OS DPI and short-window modal scrolling tested.
4. Local and cloud test fixtures sync both ways, skip selected dependencies, hold conflicts/missing paths, recover correct bytes and preserve archived data.
5. Provider test matrix covers mirror and streamed placeholder behavior (with informed hydration consent), offline transitions, cloud-client concurrent edits, replacement and rename.
6. Tray/quit, session restart, active watch stop, removal of stale locks only after owner verification, and disconnected display recovery validated.
7. Installer artifact verified on clean test system; signature and license review required before public distribution.

See [Testing](TESTING.md) and [Roadmap](ROADMAP.md).
