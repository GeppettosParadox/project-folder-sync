# Project Folder Sync — Project Overview
> Baseline v0.11 reference. See [0.12 release validation](RELEASE_VALIDATION.md) for changes and current test/build status.

**Product type:** Developer productivity / local-first desktop utility  
**Version:** 0.11.0 development preview  
**Disciplines:** Frontend engineering, UI/UX design, desktop application engineering, filesystem synchronization  
**Design language:** Command Carbon

## Executive summary

Project Folder Sync addresses a recurring developer workflow problem: active source-code repositories can contain thousands of transient dependencies, build outputs and caches that are expensive to synchronize through a conventional cloud drive. The utility links a local working folder outside the provider's sync root with a separate cloud-managed project folder. It uses filtered, bidirectional filesystem reconciliation, a preview-first interface, and recoverable manual conflict resolution to let the developer decide exactly what should be shared.

Unlike building a new cloud storage provider, the product delegates remote transfer to an existing desktop cloud client. The app focuses on local file reconciliation, configuration and understandable control over risk.

## Problem and users

| User | Need | Current friction |
|---|---|---|
| Frontend and full-stack developers | Work locally while retaining a filtered cloud copy | Dependency trees, caches and build outputs consume storage and scanner time |
| Designers who code | Clear visibility into what copies and what requires review | Synchronization conflicts and hidden background behavior are difficult to interpret |
| Multi-machine developers | Share source across devices without automatic destructive changes | Different local edits and provider availability lead to inconsistent folder states |

These are design hypotheses informed by the original project requirement, not results of a formally recruited user study. The initial motivation was a Google Drive workflow on Windows; the product deliberately uses vendor-neutral storage terminology.

## Product objectives

- Keep development work outside the cloud driver's folder while allowing a filtered counterpart.
- Avoid copying unnecessary or intentionally excluded project files.
- Make synchronization direction, state and consequences visible before applying.
- Preserve conflicting/missing files and make destructive operations deliberate and recoverable.
- Provide a responsive, accessible-oriented desktop UI across different window sizes, with adjustable appearance settings.
- Support more than one cloud vendor through ordinary filesystem paths, where the configured client exposes compatible files.

## Workflow

1. Link two existing non-overlapping directories.
2. Choose storage modes and exclusions.
3. Preview a plan identifying matching files, directional copies and items needing review.
4. Approve an eligible one-time synchronization or start continuous watching.
5. Compare, resolve or recover changes through dedicated UI when necessary.
6. Measure included/excluded logical storage and inspect the activity history.

## UX design decisions

| Decision | Rationale |
|---|---|
| Command Carbon, blue/cyan primary accents | Technical utility aesthetic with clear active states |
| Semantic badges with text | Status should remain interpretable without relying solely on color |
| Responsive navigation and stacked endpoints | Maintain control visibility for wide and narrow windows |
| Review before apply | Give users a mental model of the copy operations before files change |
| Categorized exclusion checklist | Reduce configuration burden while keeping exceptions explicit |
| Separate recovery directory | Avoid overwriting a working project during restoration |
| Explicit tray/quit choice | Make background activity a deliberate user decision |

## Technical implementation

Node.js ESM modules implement the file engine and loopback HTTP API. The frontend is plain HTML/CSS/JavaScript; Electron wraps the same authenticated interface as a desktop window. The shared exclusion catalog is used by the UI, server and engine. A SHA-256 baseline and plan fingerprint distinguish one-sided edits from conflict cases. An Electron main process owns the local service and controls tray/window lifecycle.

React and TypeScript were considered for a future UI refactor but are not used in v0.11. No databases, external cloud APIs, OAuth or hosted server are required. Network transfers, provider quota and offline placeholder management remain the cloud client's responsibilities.

## Deliverables and evidence

- 53 selectable exclusion rules in five categories; 29 recommended defaults.
- Reviewable copy plans, bounded two-file text comparison, explicit path changes, verified replacement backups and recovery export.
- Storage analytics and persistent bounded activity history.
- A responsive Command Carbon browser UI; the user previously reported the v0.9.1 browser rendering on Windows 11.
- Desktop wrapper, window geometry persistence, source/build configurations, Windows x64 executable directory.
- 19 automated core tests passing on Linux for v0.11; measured synthetic local-file benchmarks documented separately.
- Windows installer blocked during cross-build by missing Wine; Windows desktop execution, actual cloud transfers, accessibility audit and cross-platform GUI tests remain unverified.

## Success metrics and evaluation plan

| Measure | Definition | Status |
|---|---|---|
| Excluded footprint | Logical excluded bytes / total measured bytes for a selected local folder | Available via metadata analytics; not cloud quota savings |
| Preview latency | Duration of complete hash/plan construction on controlled fixtures | Measured in [Benchmarks](BENCHMARKS.md) |
| Data safety | No automatic deletion or overwrite of unresolved divergent files in regression fixtures | Tested in controlled scenarios |
| Task completion | Successful link, preview, review and two-direction sync | Core tested; end-user usability testing pending |
| Responsive behavior | Controls accessible without unintended overflow at target widths | CSS and optional test implemented; browser matrix pending |
| Recovery usability | Successful export and verification of selected backup | Core tested; user usability study pending |

There is no production usage dataset, measured adoption, task-time improvement, verified remote transfer performance or user satisfaction score to report yet.

## Portfolio positioning

**Case-study headline:** A developer-focused synchronization utility that treats file transfer as an understandable, reviewable workflow.

**Narrative:** A practical cloud-storage limitation became an opportunity to design a safe, configurable desktop utility. The design balances data safety, a developer's need for control, accessibility-oriented layouts, and filesystem constraints. The work demonstrates interaction design, responsive component styling, API contract design, state modeling, testability and operational documentation.

Suggested case-study sections: problem discovery → requirements and constraints → sync-state model and user flow → Command Carbon design iterations → prototype implementation → validation and limitations → next steps.

Use the included architecture diagrams, benchmarks, and release evidence as factual artifacts. Avoid presenting proposed usability studies or cloud savings as completed research.

## Release direction

The planned next gates are native runtime validation on Windows, installer and signing work, actual cloud-provider compatibility tests, stronger durability and recovery tooling, native streaming adapters, and a future component architecture refactor. See [Roadmap](ROADMAP.md).
