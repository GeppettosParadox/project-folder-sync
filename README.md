# Project Folder Sync

**Sync your code. Not your clutter.**

A free, local-first folder synchronization utility for developers and digital creators. Link your working directory to a folder managed by your existing cloud storage client, keep generated files local, and inspect changes before copying them.

![Project Folder Sync illustrated workflow](docs/images/01-link-folders.png)

**Status: 0.12.0 beta.** Windows, macOS and Linux are target platforms; native compatibility and real cloud service behavior are not yet certified. Use disposable folders and independent backups before using valuable projects.

## Features

- Bidirectional SHA-256-based file synchronization with an explicit initial preview.
- 53 configurable exclusion rules for dependencies, build artifacts, caches, credentials and other files; custom filename/directory exclusions.
- Conflict review, explicit version selection, guarded rename/removal and recoverable replacement backups.
- Storage analytics (logical file sizes, not cloud quota), persistent activity and responsive Command Carbon interface.
- Local Node.js browser console or Electron desktop shell. No app account, telemetry or hosted storage.
- Windows/macOS/Linux target builds; directory paths must already exist. Cloud uploads and downloads remain the responsibility of your installed storage client.

## Get started

### Download the app
Open this repository's **Releases** section for available beta builds. On Windows, extract the entire portable ZIP and run `Project Folder Sync.exe` inside it. Keep its sibling files together. Builds without signatures may trigger OS warnings; do not disable security controls. Use only trusted releases and compare their published SHA-256 checksums.

### Run from source
Install maintained Node.js 24 (22.12+ also intended). From the source directory, outside your project/cloud roots:

```sh
npm start
```

No app runtime packages are required for the browser console. For desktop development:

```sh
npm ci
npm run desktop
```

First use: link two **existing separate** test directories, select exclusions, then Preview → Review files → Sync once. Start watching only once the first sync is verified.

## Documentation

- **[Illustrated how-to-use guide](docs/HOW_TO_USE.md)** — setup, concrete examples, sync, recovery and troubleshooting
- [Development and operations reference](docs/DEVELOPMENT_AND_REFERENCE.md)
- [Project overview](docs/PROJECT_OVERVIEW.md)
- [Architecture](docs/ARCHITECTURE.md) · [Specifications](docs/SPECS.md) · [API](docs/API.md)
- [Design system](docs/UX_SPEC.md) · [Architecture decisions](docs/ADR.md)
- [Benchmarks](docs/BENCHMARKS.md) · [Testing](docs/TESTING.md) · [Runbooks](docs/RUNBOOKS.md)
- [0.12 release validation](docs/RELEASE_VALIDATION.md) · [Publishing instructions](docs/GITHUB_PUBLISHING.md)
- [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

## Important limitations

- This is not source control, a full backup product, a cloud storage service, or a secret scanner.
- Exclusions skip files in both directions; they never delete already-existing excluded files. Backup data can contain sensitive contents.
- Local on-demand streaming is not implemented. Cloud stream mode requires your provider's configuration and explicit consent to possible downloads.
- Native platform testing, installer/signing, provider validation, race/crash recovery testing and dependency audit are release gates. Scan uses full hashes; no incremental file watcher is implemented.
- Conflict resolution is manual. Automatic file removal is disabled. Unexpected watch errors stop the job; re-preview before restarting.

## Contributing and licensing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md) first. Licensed under [MIT](LICENSE); dependencies retain their own licenses.
