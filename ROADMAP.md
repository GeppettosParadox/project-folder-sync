# Roadmap

## 0.12 beta — source and Windows unpacked testing
- [x] Core synchronization and review, 53 exclusion presets, recovery, storage analytics.
- [x] Desktop wrapper, responsive theme and preferences.
- [x] Cross-platform path validation, safe watch stop, unchanged baseline optimization.
- [ ] Run CI on Windows, macOS, Linux; native startup, tray and quit smoke tests.
- [ ] Validate real Google Drive, OneDrive and Dropbox folders with disposable files.
- [ ] Verify Windows installer, macOS builds, Linux AppImage and signing/notarization.
- [ ] Independently test crash recovery, external concurrent edits and provider disconnects.

## Future candidates
- Native folder chooser and improved setup.
- Project framework detection and explicit .gitignore import/preview (document differing syntax).
- Incremental scans without weakening integrity checks, cancellable bounded scans.
- Backup storage budget and explicit retention controls, never auto-delete without policy.
- Community accessibility review, cross-platform release pipeline, dependency security review.
- True local streaming only after an OS-specific provider feasibility and safety assessment.
