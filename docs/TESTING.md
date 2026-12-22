# Quality and verification — v0.11
> Baseline v0.11 reference. See [0.12 release validation](RELEASE_VALIDATION.md) for changes and current test/build status.

## Evidence summary

On 2026-12-22, the v0.11 source was rerun with Node v24.24.0 on Linux x64: **19 tests passed, 0 failed, 0 skipped**. The Node test runner reported approximately 3.62 seconds total elapsed time (not a performance benchmark). See [test output](../benchmarks/core-test-v0.11.txt). The benchmark runner completed nine isolated trials; see [Benchmarks](BENCHMARKS.md).

The Windows 11 user reported startup and showed rendering of the v0.9.1 browser UI. No end-to-end result was reported for the Windows desktop edition or actual provider transfer. v0.11 Windows x64 executable directory was generated and its ASAR app contents compared with source; it is not a native runtime pass. NSIS build failed because Wine was absent; no usable installer was produced. Linux desktop smoke launch was blocked by operating-system socket restrictions and Chromium browser smoke runs were blocked by missing browser executable. GitHub CI definitions are present but no completed workflow runs are established.

## Automated test coverage

| File | Coverage |
|---|---|
| sync.test.mjs | Decision matrix and filesystem end-to-end reconciliation |
| app.test.mjs | Auth, root isolation, modes, persistence, preview gating, watch, reverse copy and exclusion |
| exclusions.test.mjs | Catalog IDs/defaults, custom rules, two-direction skip, API persistence and validation |
| platform.test.mjs | OS-specific state directories and browser command selection |
| plans.test.mjs | Stale plan rejection, conflict resolution, collision protection |
| recovery.test.mjs | Journal rotation, restart, backup integrity and separate recovery copy |
| insights.test.mjs | Bounded line diff, API reviewed compare, read-only analytics and size limits |
| path-changes.test.mjs | Reviewed rename/removal in both directions, backup safety |
| appearance.test.mjs | Enum validation, auth and saved device preference persistence |
| desktop/window-state.test.mjs | Connected/disconnected screen bounds and malformed preferences |
| ui-smoke.test.mjs (optional) | Browser UI link, exclusions, preview/apply, history, analytics, stream blocking, appearance, resize and scroll; not part of 19 core tests |

Run `npm test` from repo root. For optional UI tests, use a dedicated development checkout with Playwright and compatible Chromium installed (do not add runtime dependency to desktop app):
```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
npm run test:ui
```
Optional CHROMIUM_PATH sets a browser executable path. The test creates isolated temporary folders. It does not exercise native Electron chrome/tray.

## Manual release matrix (pending unless stated)

| Test | Expected | Status |
|---|---|---|
| Windows 11 browser dashboard (v0.9.1) | Launch, previous link shown | User screenshot confirmed older version |
| Windows x64 v0.11 packaging | PE executable with matching ASAR content | Built, static verification only |
| NSIS installer | Complete runnable installer | Blocked by missing Wine |
| Windows 11 desktop | Launch, resize, maximize, minimize, native menu, tray, quit | Pending |
| Windows 10 supported configuration | Same flows; verify actual runtime compatibility | Pending |
| macOS Intel/Apple Silicon | Desktop/launcher, geometry/permissions, file operations | Pending |
| Linux desktop | Desktop launch, tray variants, permission tests | Environment blocked GUI, core pass |
| Mirror provider folders | Sync local→cloud and cloud→local, verify provider state separately | Pending actual provider |
| On-demand placeholders | Consent, hydration, offline/error, no silent reads without consent | Core gate tested; providers pending |
| Conflicting edits | No automatic winner; explicit backup/recovery | Core pass, UI/provider pending |
| Rename/removal | Eligible unique rename / opted-in removal and recovery, no auto delete | Core pass, provider pending |
| Disk full/crash | No silent loss; preserve staged/original/backup and inspect baseline | Fault injection pending |
| Multiple instances | Preserve live lock; stop safely; stale owner handling | Core lock check pass, desktop pending |
| Window layout | 320,390,650,900,1200,1440,1920 CSS px; theme/scale/density; short modal scroll | Optional test implemented, rendering pending |
| Keyboard & assistive tech | Tab, focus, Escape, hidden scrollbar scroll, contrast, screen reader | Manual audit pending |
| High DPI and multi-monitor | Windows 125/150/200% scaling; disconnected display and saved bounds | Geometry logic pass; actual displays pending |
| Clean install/uninstall | No data loss, signed installer, preserve app data as intended | Pending |

## Release decision

Current status: development preview only. Require passing core matrix, native desktop smoke, storage-provider tests, archive integrity, security review, backup/restore validation, dependency and signing review before production. Keep benchmark claims limited to measured hosts/workloads. Do not publish a failed installer artifact.
