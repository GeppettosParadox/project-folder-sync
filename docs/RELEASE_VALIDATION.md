# 0.12.0 beta release validation

## Changes
- All included path components must be conservatively Windows-compatible across platforms. Nonportable paths are blocked in preview instead of silently creating incompatible destinations.
- Browser and CLI continuous watch exit on unexpected scan/apply errors; investigate and obtain a fresh preview before restarting. No automatic retry.
- Unchanged passes no longer write the baseline. A new baseline is written when hashes change; each completed copy remains checkpointed.
- New links default to Mirror on both sides. Existing configurations remain unchanged.
- Existing instance errors display the recorded PID where readable. Locks are never automatically removed. Invalid project configuration errors identify the file and fail startup rather than ignoring a potentially overlapping project.
- No changes to on-disk baseline schema; data retained from earlier versions.

## Verified here
- Node 24.24.0 on Linux: 23 of 23 core automated tests passed, including new nonportable path, no-op state persistence, watch disconnect and lock tests. See [test log](../benchmarks/core-test-v0.12.txt).
- 9 synthetic benchmark trials passed. Medians in ms (preview, initial apply, delta apply): 100 files 102.727 / 612.413 / 253.250; 500 files 185.938 / 2163.815 / 1292.261; 8 two-MiB files 53.291 / 368.349 / 161.562. [Raw data](../benchmarks/results-v0.12.json). Ran during development/build activity on this host; not a controlled speed comparison and not cloud timings. Full hash scans remain.
- Electron Builder produced the unsigned Windows x64 unpacked package on Linux. This is a complete directory, not a standalone EXE. Build succeeded, but execution has not been verified on Windows.

## Not verified / known limits
- Browser smoke test was attempted; unavailable Chromium binary prevented startup, so UI interaction tests did not run. Included CI workflow provisions Chromium.
- Native installer: earlier 0.11 attempt lacked Wine; no verified 0.12 installer supplied. Windows-native GitHub Actions workflow is configured but not executed here.
- macOS arm64/x64 and Linux AppImage builds, OS signing and actual Google Drive/OneDrive/Dropbox tests are pending.
- True local streaming, incremental scans, native folder chooser and automatic update not implemented. Cloud streaming can hydrate included files.
- External filesystem concurrency, provider races, path aliases and crash scenarios cannot be eliminated by hash checks alone. Independent backups and disposable trial folders are required before using important files.
- No dependency/security audit or universal compatibility certification. This is beta software, not a production-ready backup system.

## Release decision
Publish source as beta if desired. Upload only verified platform artifacts; test the portable on a disposable Windows project before making it widely available. Never bypass OS security warnings, delete a live lock or distribute a partially generated installer. Maintain a private vulnerability-reporting channel.
