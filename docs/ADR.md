# Architecture decision records
> Baseline v0.11 reference. See [0.12 release validation](RELEASE_VALIDATION.md) for changes and current test/build status.

Retrospective decisions for v0.11, written after implementation. Status describes current source rather than a future guarantee.

| ID | Decision | Status |
|---|---|---|
| 001 | Separate local working folder and cloud-managed counterpart | Accepted |
| 002 | SHA-256 shared baseline and review gate | Accepted |
| 003 | Shared exclusion rule catalog | Accepted |
| 004 | Local Node API + simple UI first | Accepted |
| 005 | Electron desktop wrapper without rewriting the engine | Accepted |
| 006 | Recoverable manual path changes instead of automatic deletion | Accepted |
| 007 | Cloud stream consent; defer native local streaming | Accepted |
| 008 | Local JSON/JSONL storage with explicit state version | Accepted |

## ADR-001 — Filesystem integration rather than provider-specific APIs
**Context:** The original goal was to skip dependency trees while retaining cloud copies. Providers differ in auth and placeholder behavior.  
**Decision:** Work with two filesystem-accessible folders and let the existing provider client handle remote transfers.  
**Consequences:** Broad potential compatibility, no provider credentials or OAuth. Cannot guarantee remote sync completion or avoid provider hydration on content reads. Real provider validation remains necessary.  
**Alternatives:** Per-provider APIs, native cloud adapters, git-only workflow.

## ADR-002 — Baseline reconciliation and approved previews
**Decision:** Hash both trees and compare each relative path with the shared SHA-256 baseline, rejecting stale plan fingerprints on initial manager apply.  
**Consequences:** Understandable conflict semantics and detection beyond timestamps; repeated full scans and state serialization cost throughput. Copy verification reduces but cannot eliminate race conditions. No global transaction.  
**Alternatives:** Timestamp-only matching, filesystem event cache, database-backed journal/transaction model.

## ADR-003 — One exclusion catalog
**Decision:** Share one list and matcher across renderer, validated API, sync engine and analytics. Retain legacy omission semantics while new UI links select recommended defaults.  
**Consequences:** Consistent exclusion behavior; broad name patterns can hide important project content. Catalog is not a secret scanner.  
**Alternatives:** User-written glob engine, provider-specific ignore rules, .gitignore import.

## ADR-004 — Dependency-free local browser interface
**Decision:** Build plain HTML/CSS/JS and a Node HTTP loopback server first. Keep source/config outside synchronized roots.  
**Consequences:** Easy first-run and no npm runtime install for browser mode, but manual UI state/render complexity grows. React/TypeScript remains an option, not implemented.  
**Alternatives:** Start with a framework, CLI only, hosted web dashboard.

## ADR-005 — Desktop via Electron
**Decision:** Reuse loopback engine/UI in Electron main/renderer with sandboxing, no renderer Node access, tray and geometry persistence.  
**Consequences:** Same interaction model and cross-platform packaging possibilities; larger bundled runtime, patching and signing obligations. Native launch and complete installers are pending.  
**Alternatives:** Tauri or platform-native UI; would require different runtime/bridge and additional validation.

## ADR-006 — Manual path changes and separate recovery
**Decision:** Never automatically delete or propagate a rename; allow individually reviewed unique-content renames and explicitly enabled removals with verified backups. Recover to independent paths.  
**Consequences:** Safer defaults and transparent recovery, but more review steps, accumulating backups and possible reappearance without tombstones.  
**Alternatives:** Automatic mirror deletion, tombstone database, versioned restore-in-place.

## ADR-007 — Explicit hydration consent
**Decision:** Cloud Stream describes existing cloud client mode and requires consent for full file scans. Local Stream selection exists but blocks syncing until OS file providers are implemented.  
**Consequences:** Avoids pretending placeholder support; active dev folder uses Mirror. Native file providers and metadata-only incremental sync are substantial future work.

## ADR-008 — JSON files and bounded journal
**Decision:** Store config and baseline in private per-project JSON, write state through temp file/rename, retain JSONL history and indexed backups.  
**Consequences:** Inspectable and dependency-light; whole-state rewrite cost, best-effort logs and no fsync/distributed transactional guarantees. Consider durable database and retention policy after profiling.

