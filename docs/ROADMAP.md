# Roadmap and release gates

Current v0.11 is a development preview. The order below is a proposed technical plan, not a promised schedule.

| Priority | Milestone | Acceptance |
|---|---|---|
| P0 | Native Windows validation | User verifies launch, resize/scroll, tray background operation, safe quit and existing config |
| P0 | Actual sync correctness and provider matrix | Disposable mirror/on-demand/offline fixtures across two directions; verify cloud client separately |
| P0 | Reliable Windows packaging | Complete native-host installer and unpacked distribution, clean install/uninstall, get appropriate code signing; published checksum and release notes |
| P0 | Crash/data safety hardening | Interrupted-copy and full-disk fault injection; lock ownership recovery, durable baseline improvements, no silent destructive outcomes |
| P1 | macOS/Linux and additional architectures | Native builds, permissions/signing/notarization where needed, display/tray variants; actual OS compatibility documented |
| P1 | Backup management | Footprint, explicit retention policies, export and validated restore workflows; preserve provenance |
| P1 | Performance | Large folder benchmarks, incremental hash metadata/index with correctness checks, bounded state serialization, concurrency/backpressure |
| P1 | UI quality | Responsive/generic window matrix, a11y audit, usable dialogs, user research task success |
| P2 | Native local streaming | Windows Cloud Files integration, macOS File Provider integration, suitable Linux provider; hydration, pinning, cache eviction and provider-specific tests |
| P2 | Deletion/rename robustness | Tombstones and ambiguity handling, durable change journal, safe merge experience |
| P2 | Component architecture | Evaluate React/TypeScript migration only after measured need; reusable tokens/design system |
| P2 | Background capabilities | Opt-in launch at login, notifications, potentially service mode with explicit security model |
| Future | Remote/mobile UI | Separate authenticated remote-access architecture; never expose current local API |

## Explicit non-goals for v0.11

No native local streaming; no cloud quota API or automatic provider config; no automatic destructive cleanup; no production signed installer; no Windows service, autosync on launch, verified mobile support, distributed locks or remote web account. No production uptime, transfer throughput or usage claims.
