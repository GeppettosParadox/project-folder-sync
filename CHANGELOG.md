# Changelog

## 0.12.0 — beta

- Block nonportable Windows-style reserved components and aliases on every OS.
- Watch mode stops on unexpected errors rather than automatically retrying; require a new preview.
- Avoid rewriting the baseline when no hashes change.
- New links default to mirror on both sides; existing settings are preserved.
- Report the recorded application lock PID and identify unreadable project configuration files without deleting data.
- Add release safety tests, illustrated usage guide, and GitHub workflows.
- Windows x64 unpacked package built (unsigned); native runtime, installer, macOS and Linux builds remain unverified.


Retrospective development milestones; these are not claims of published production releases.

## 0.11.0 — Desktop development edition

- Electron wrapper, native menu zoom, resizable window, tray prompt/quit lifecycle, saved geometry clamping.
- Desktop build commands and cross-platform packaging workflow.
- Windows x64 unpacked GUI executable cross-packaged; ASAR content checked. NSIS installer failed at Wine-dependent step; native launch tests pending.
- 19 core tests passed on Linux x64; desktop native UI not validated.

## 0.10.1 — Modal polish

- Visually hidden modal and nested result scrollbars, retained native scrolling and keyboard focus.
- 17 core tests passed; browser rendering verification remained pending.

## 0.10.0 — Responsive appearance

- Full/icon/compact navigation, stacked endpoints, theme, text scale, density and accent preferences.
- Authenticated persisted appearance settings; clearer lock error.

## 0.9.1 — Branding

- Rename Project Sync to Project Folder Sync while retaining legacy internal state paths.

## 0.9.0 — Command Carbon UI

- Carbon dark surfaces, semantic status colors, responsive dashboard, project search and activity panel.

## 0.8.0 — Reviewed path changes

- Unique-content rename candidates, optional reviewed removals, verified backups and staged handling.

## 0.7.0 — Insights

- Bounded line comparison and metadata-only logical storage analytics.

## 0.6.0 — Activity and recovery

- Rotating per-project activity journal, manifest-indexed backup/recovery.

## 0.5.0 — Reviewed plans

- Preview fingerprints, action review, guarded explicit conflict resolution.

## 0.4.0 — Cross-platform setup

- Platform data-directory and launch support, test workflow, preservation of existing profiles.

## 0.3.x — Exclusions

- 53-rule catalog, grouped checklist, legacy policy compatibility, independent custom names and secret warning.

## 0.2.x — Management UI

- Multi-project link management, configurable modes, preview/apply/watch.

## 0.1.0 — Prototype

- Local two-folder CLI sync with filtered hashing, shared baseline and non-destructive defaults.
