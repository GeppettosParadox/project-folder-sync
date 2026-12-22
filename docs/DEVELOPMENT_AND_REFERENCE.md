# Project Folder Sync — Development and operations reference (0.12 beta)

Project Folder Sync links local project folders to filesystem-accessible cloud storage folders while
excluding dependencies and generated files. It is a local Node.js application
with a browser-based management console; no internet service or OAuth token
is required by this application. Your cloud storage client handles cloud
upload and download. This version includes an Electron desktop wrapper. It is not a Windows service.

## Desktop application (0.11)

The same authenticated loopback sync service and responsive browser UI now run inside a native Electron window. The Electron renderer is sandboxed; Node integration is disabled, external navigation and popups are blocked, and the main process owns the sync engine. No new cloud provider access is added.

- Resize, snap, maximize and minimize without stopping sync. Closing offers a choice to keep running in the system tray (where supported) or quit. Quit waits for outstanding sync operations to finish.
- The native menu includes zoom in/out/reset; appearance preferences and hidden modal scrollbars are retained.
- Window bounds and maximized state are saved separately; invalid or disconnected display positions are clamped to the current screen.
- The desktop and browser editions deliberately share the existing sync data directory. Stop one edition before launching the other; app.lock still prevents simultaneous engines. Do not remove a live lock.
- No automatic launch on login, Windows service, or native local streaming yet. Windows 10/11 and macOS/Linux are intended targets, not a promise of compatibility on untested OS versions.

### Start or build from source

Use a maintained Node.js 22.12+ or 24 installation. From the extracted directory, outside any linked folder:

```powershell
npm ci
npm run desktop
```

The first run downloads Electron. The browser mode still works without installing dependencies using `npm start`.

To generate a Windows x64 installer on a Windows machine:

```powershell
npm run build:win
```

The output is in `dist`. For a portable executable, run `npm run build:win:portable`; for an unpacked executable directory, run `npm run build:win:dir`. Keep the entire unpacked directory together. macOS and Linux package commands are `npm run build:mac` and `npm run build:linux` on the corresponding host. No production code-signing identities are configured; this is a development build. Do not disable OS security controls to install it.

## What's new in 0.10.1

Modal scrollbars are visually hidden, including nested review and comparison lists. Scrolling remains enabled for mouse, trackpad, touch and keyboard; nested result regions have visible keyboard focus. Main dashboard scrollbars remain unchanged.

## What's new in 0.10

- Responsive workspace shell: full navigation on wide windows, icon rail at intermediate widths, compact navigation and stacked folder cards on narrow windows. Recent activity moves beneath the project area when space is limited.
- Appearance settings: Command Carbon, light or system theme; compact, comfortable or spacious density; 90–125% text scale and blue, cyan or violet action accents. Browser zoom remains available with Ctrl+plus/minus/0 (Cmd on macOS).
- Appearance preferences are saved in the application's authenticated local data directory in appearance.json, independent of browser ports or project configurations. Preview changes can be canceled by closing the dialog.
- Improved startup lock message. No automatic lock removal, which could risk simultaneous synchronization. Stop the previous instance using Ctrl+C before upgrading.
- All existing project settings and sync safety behavior are retained. This is still the local browser build, not a packaged executable; native window sizing and state restoration are deferred to the desktop shell.

## What's new in 0.9.1 — Project Folder Sync

The application is now branded Project Folder Sync. Legacy internal state paths and keys remain unchanged to preserve saved projects and recovery data.

## What's new in 0.9 — Command Carbon

- Carbon black, graphite, restrained blue/cyan accents, and sharp borders across every management screen.
- Semantic status colors distinguish transfer directions, review, conflict, rename, errors and successful changes. Text labels remain visible; color is not the only status indicator.
- Responsive dashboard, project/path search and a recent workspace activity panel showing up to 12 real current-session events (saved per-project history remains available under Activity & recovery).
- Unified settings, exclusion controls, file review, comparisons, recovery, and storage analytics styling; keyboard focus treatments and reduced-motion support.
- Existing project configuration, exclusion rules, preview/approval requirements, sync rules and recovery logic are unchanged. No native streaming or cloud-provider capabilities are added in this release.

## Cloud provider compatibility

The cloud drive folder can be any accessible local or mounted directory,
such as one managed by Google Drive, OneDrive, Dropbox, or another cloud
storage client. These are intended use cases, not independently verified
integrations. The app uses ordinary filesystem operations and does not
authenticate to provider APIs, configure cloud clients, or monitor their
upload completion. Provider-specific placeholder, conflict, and replacement
behavior still requires testing on each OS and provider.

Existing saved links retain their paths and settings. Internal JSON keys
such as `drive` and `driveMode` remain unchanged for compatibility.

## Device compatibility and startup

| Platform | Launch | Status |
|---|---|---|
| Windows 10 / 11 | `start-windows.cmd` | Targeted; real-device testing pending |
| macOS (Intel / Apple Silicon) | `sh start-macos.command` | Targeted; real-device testing pending |
| Linux (desktop / server) | `sh start-linux.sh` | Core tests passed on Linux x64 |
| Other desktop/server hosts | `node app.mjs --no-browser` | Experimental if a supported Node.js runtime and filesystem are available |
| Android / iOS / iPadOS | Not available | Separate native or securely authenticated remote client required |

Use Node.js 22 or newer **that supports your exact OS and architecture**.
Node.js 22 documents Windows 10 and macOS 11 as technical platform minima,
but unsupported vendor OS releases are outside its official support policy.
Prefer a currently supported OS and maintained runtime; do not interpret
these targets as a promise of support for obsolete operating systems.
See https://github.com/nodejs/node/blob/v22.x/BUILDING.md#platform-list.

1. Install a compatible Node.js runtime; check with `node --version`.
2. Extract this ZIP into a tools directory outside the folders to synchronize.
3. Use the launcher in the table, or run `node app.mjs` from that directory.
   On a headless machine use `node app.mjs --no-browser`.
4. Keep the console open. The launcher prints a private, temporary local URL
   and attempts to open the default browser on supported desktops. Paste
   the full URL into a browser yourself if that does not happen. The service
   listens only on the running device's loopback interface; do not place it
   directly on the network or share the session URL.
5. Choose **Link project**. For the first test, use two separate disposable
   directories, not your active projects.
6. Enter both existing absolute paths; set Local to Mirror and select the
   actual cloud folder mode (Mirror for a normal disposable directory).
7. Save, run Preview, and choose Review files to inspect the planned
   operations. Apply the reviewed plan or click Sync once to test. Modify test files separately on each side and repeat.
8. When ready, Start watching for continuous synchronization. Stop ends the
   job after the current operation/pass finishes. Ctrl+C in the launcher
   stops all jobs and releases locks.

No npm install is required to run the program. A local random session token,
loopback-only binding, strict Host/Origin checks, and static content security
policy limit access to the management API. Any other software with access to
your user session or local files can still be a threat.

## Storage modes

| Endpoint | Mirror | Stream |
|---|---|---|
| Local development folder | Supported | Configurable, but intentionally blocks sync (native provider pending) |
| Cloud drive folder | Supported as a normal filesystem | Supported when accessible as a normal file path, with explicit download consent |

The cloud drive selection does **not** change your provider's settings. Configure the
actual availability mode in your cloud client and enter its correct path. The
engine hashes each included file, so even preview in cloud Stream mode can
download all included files; it does not implement cloud-aware metadata-only
scanning. Do not select the stream mode unless this is acceptable.

For active projects, use Local Mirror. True local Stream mode requires
separately implemented and validated platform adapters: Windows Cloud Files
API, a macOS File Provider integration, and an appropriate Linux filesystem
provider such as FUSE. Those are future targets, not implemented features.
No placeholders or cache eviction are created by this release.

Mode settings are editable after stopping the project. Saving settings
invalidates the previous preview. When switching your cloud client's mode, wait for
its transfers to finish before changing settings. If the path
changes, stop and archive the old link, verify both folders and backups, then
create a fresh link with the new path. Archiving retains its configuration,
state and backups and does not delete project files. A new link starts from
a fresh baseline and may copy previously missing files. Always preview.

## Managing several projects

Each pair must have two separate existing non-overlapping directories.
Overlaps with other non-archived pairs, app source, or managed state are
blocked. A pair's configuration and state live in the platform's application data
directory, under a project-specific ID:

- Windows: `%LOCALAPPDATA%\ProjectSync`
- macOS: `~/Library/Application Support/ProjectSync`
- Linux: `$XDG_DATA_HOME/ProjectSync` or `~/.local/share/ProjectSync`

When a previous version's data directory already exists, the app continues
using it instead of silently creating a new profile. No state is moved. A stopped project can edit modes, intervals
and extra exclusion names. Archived links are shown separately.
Only one management instance can use the same data directory.

## Exclusion checklist (v0.3)

Open a project's Settings → Additional exclusions. The catalog has 53
selectable rules in five categories: dependencies, build outputs, caches &
temporary files, secrets & credentials, and version control & system files.
Each category can be expanded, selected or cleared independently. Select all,
Clear all and Recommended apply to the built-in checklist only. Custom exact
file and directory names remain independently editable below the checklist.

New links created in the interface select 29 recommended rules, including
the 19 legacy exclusions and additional common credential patterns. Existing
v0.2 links without a saved selection retain exactly the legacy rule set; no
silent new exclusions are applied to existing links. You can choose Recommended
to opt into the new recommended list. Some names are optional because they can
contain first-party source or project configuration (e.g. packages and .npmrc).

Checked means excluded. File patterns are matched by name, case-insensitively,
at every depth in both directions. The .env.* rule deliberately permits
.env.example unless its separate checkbox is selected. Clearing recommended
secret exclusions may allow private material to sync; the interface displays a
warning. This checklist is not a secret scanner and cannot guarantee that all
credentials have been excluded.

For CLI configuration, set `builtInExclusions` to an array of rule IDs in
`web/exclusions.mjs`. Omit it for legacy defaults; an empty array selects
none. Custom `excludeDirectories` and `excludeFiles` remain additive. A
previously copied file is not deleted when its exclusion is re-enabled.
Saving settings requires a fresh preview before apply. Stop jobs before editing.

## File review and conflict resolution (v0.5)

Run **Preview**, then use **Review files**. The file review shows planned
copies to local/cloud, conflicts, missing files, and blocked paths. Search
relative paths, filter by action, and page through 100 results at a time.
Local, cloud, and last-synchronized hashes identify the versions. Compare versions opens a read-only text diff for supported conflicts; no automatic text merge is implemented.

A preview creates a session-specific plan ID and a fingerprint of the included
files, hashes, directory namespace and baseline. **Apply reviewed plan** and
**Sync once** require that exact plan. A fresh scan checks the fingerprint
before any project file is copied. If it differs, the operation stops and the
user must run a new preview. Continuous watching checks the initial approved
plan; subsequent watch passes are automatically planned and applied, rather
than individually approved. Later watch passes preserve conflicts and missing
files, and stop watching on an unexpected error; a new preview is required.

When both copies differ, choose Keep local or Keep cloud after inspecting them
externally. A confirmation is required. The engine checks the reviewed
fingerprint again and saves a backup of the replaced destination bytes before
copying the chosen file. Only two-file conflicts are eligible for this action;
missing files and filename/file-directory collisions are not resolved by a
winner choice. Every resolution invalidates the preview. Run Preview again
before any further apply or resolution.

A reviewed plan is deliberately in-memory only; after an app restart
or configuration change, a fresh preview is required. The latest review shown
after an apply is a historical observation, not an approved pending plan.
Although fingerprint and per-file hash checks reduce race risk, a multi-file
apply is not an atomic transaction: an edit during the operation can interrupt
the pass after some earlier files have already synchronized. The backup and
checkpoint policy still applies. No automatic removal or automatic conflict winner has been added.

## Activity history and recovery library (v0.6)

Open **Activity & recovery** on a linked or archived project.

- **Activity history** displays persisted per-project events, searchable by
  message/path and filterable by file changes, review issues, errors, or other
  activity. New events are appended to a local JSON-lines journal. It retains
  up to three 4 MiB log files (approximately 12 MiB per project; a large final
  record can slightly exceed the limit). Rotation discards the oldest log
  segment, not project files or backups. Earlier releases did not persist
  activity; events from those sessions cannot be reconstructed.
- **Recovery versions** lists backups by relative path, source side (local,
  cloud or unknown), timestamp and size. Backups created in v0.6 record a
  SHA-256 checksum, which is verified before recovery. Older backups have no
  original recorded checksum and are labeled legacy; only the consistency of
  the current backup and recovered copy can be verified.
- **Recover copy** creates a new uniquely named directory under the project's
  `.project-sync-state/recovered/` folder, then copies the selected version
  there. It never writes into either linked project folder and never replaces
  an older recovery copy. Use the displayed path to inspect the recovered
  file and manually merge it into your project if desired. Stop active sync
  jobs before recovering. Archived projects can still recover their backups.
- If a backup's current bytes differ from its recorded checksum, recovery
  refuses to export it. Invalid or incomplete backup entries are reported.
  No automatic backup pruning is performed; backups and recovered copies can
  accumulate, so review disk usage periodically.

Activity logging is best-effort, not an audit-grade transactional journal.
Log failures appear in the project card. Activity logs and backup manifests
remain on the local device; filenames and file contents may be sensitive.
The application does not upload its private state. CLI operations create
backup manifests, but the persistent activity journal is specific to the
management console.

## Text comparison and storage analytics (v0.7)

### Compare versions

Run Preview → Review files and select Compare versions on a two-file
conflict. The side-by-side display aligns lines, highlights replacements
and side-only lines, shows line numbers and changed line endings, and
provides a Changes only toggle. This is a two-version line comparison, not
a semantic comparison or automatic three-way merge. Keep local / Keep cloud
remain explicit separately confirmed actions.

Comparison only accesses the two files in a current authenticated conflict
review. Contents are read locally on demand, verified against the reviewed
SHA-256 hashes, transmitted to the local browser without caching, and never
written into the activity journal. An excluded, missing, or stale file
cannot be compared. Valid UTF-8 text up to 128 KiB and 1,200 lines per side
is supported. Binary, unsupported-encoding, and larger files show a reason
instead of a text diff. No project files are changed by comparison.

### Storage analytics

Stop active synchronization, choose Storage analytics, then Measure storage.
The report measures logical included/excluded bytes and file counts on each
side using metadata only. It totals excluded files by the first matching
category, inheriting the exclusion category for all descendants of an excluded
directory so overlapping rules do not double-count. It skips symlinks, special
files and internal sync temporary files. Excluded file contents are not opened
or hashed by the analytics scan. Directory/provider metadata may still be
retrieved by a cloud storage client; this scan is distinct from full-file
sync hashing.

The report measures **logical file sizes**, not allocated disk space, compressed
size, deduplicated storage, actual cloud quota, or transfer cost. Excluded local
bytes are the footprint skipped by current rules, not guaranteed savings.
Files already present on the cloud side are counted separately and never
automatically deleted. Each scan is capped at 100,000 encountered entries per
side and 100 directory levels. Errors, skipped links and special entries, or
a reached limit produce a clearly labeled partial report. Results are point-
in-time measurements, not a live provider quota API. Hard links may be counted
by path; metadata and concurrent edits may make the result approximate.

## Reviewed rename and removal handling (v0.8)

Project settings has two independent controls:
- **Detect possible file renames** (default on): identify a previously
  synchronized file missing on one side whose unchanged surviving counterpart
  and one untracked new path on the changed side have identical SHA-256
  content. The old baseline hash must be unique across the baseline and
  each current included tree. A candidate is held for manual review rather
  than automatically copying its new path or removing its old path.
- **Allow reviewed removals** (default off): expose a removal action only
  when a tracked file is absent on one side and its surviving version
  matches the previous baseline. A changed survivor or ambiguous detected
  rename remains a review issue. Turning the setting on does not automatically
  remove files.

Run Preview → Review files and select Possible renames or Reviewed removals.
Review the original/new paths and the affected side. Each action requires a
separate confirmation and the exact current plan ID. Before applying, the
engine rebuilds the plan and rejects stale changes. A rename creates the
new matching copy without overwriting an existing destination; it backs up
the old destination before removing the old path. A removal backs up the
surviving file, verifies the backup and records its SHA-256 before removal.

The old copy is staged with a unique internal temporary name in its own
directory, then removed only after backup and file checks succeed. A failure
can leave the staging file for inspection, or a new copy and old copy together.
The user may recover the recorded old version from Activity & recovery into
a separate directory and manually restore it. The backup catalog distinguishes
rename backups, removal backups, and replaced versions.

**Sync once, continuous watching, and CLI apply do not approve or execute
these path changes.** Each action is manual-only in the management console.
An approved action invalidates its preview and requires a fresh one for the
next action. Switching rename detection off reverts to normal new-file copy
and missing-file behavior. This version does not resolve case-only renames,
modified-content renames, ambiguous duplicates, or whole directory moves
as a single operation; it never removes directories. If a cloud client
propagates an approved removal or rename to other devices, the local verified
backup remains separate. A path that reappears later can be treated as new;
persistent deletion tombstones are not implemented. Do not use this as a
substitute for independent backups. Changes during a staged transfer,
provider behavior, or a crash can interrupt the operation; it is not a
filesystem transaction.

## Safety policy

- A fresh preview is required before each manual apply or starting watch mode. Preview creates internal lock/state directories but doesn't modify
  project data; a streamed file can nevertheless be downloaded by the cloud client.
- Identical file hashes prevent copy loops; only one-sided changes from a known
  shared baseline are copied automatically.
- Initial differing copies and divergent changes are left untouched, as are
  previously tracked files missing on either side.
- Automatic removal and rename propagation are disabled. Reviewed manual path changes are available as described above.
- An overwritten destination is backed up outside the linked folders in each
  pair's .project-sync-state/backups; backups are not automatically pruned.
- A flash/virtual drive that is unavailable causes sync to fail safely; watch
  mode stops and requires a new preview. Root redirection is blocked. Cloud availability and transfer
  completion are not independently verified.
- Exclusion settings are selectable per project. A checked rule skips its
  matches in both directions; an unchecked rule allows matches unless another
  enabled or custom exclusion applies. The engine's own temporary files always
  remain excluded. Exclusions never automatically remove existing copies.
- Conflicts require manual inspection and merging; there is no automated
  conflict winner. Use the explicit review choice or merge both copies externally to establish the new baseline.
- Never treat synchronization as a replacement for independent version control
  or backup. Real file system concurrency cannot be made fully race-free by
  this prototype. Avoid overlapping sync services and edits during a first sync.

If a hard crash leaves app.lock or a project's run.lock behind, verify that no
other Project Folder Sync process is running before manually removing the lock.
Do not delete state.json to clear a warning.

## Verification

`npm test` runs the dependency-free tests (engine decision matrix,
end-to-end local filesystem reconciliation, authenticated API, pair isolation,
mode switching, preview gating, watch/stop, and persisted state).
All nineteen passed in Linux with Node.js 24, including exclusion matching, persistence, migration, independent custom rules, no automatic deletion, stale-plan rejection, verified conflict resolution, bounded journal rotation, backup integrity checking non-destructive recovery, text comparison bounds, stale-file rejection, and read-only exclusion analytics, reviewed rename/removal handling and recovery.

An optional Playwright workflow test is included. To use it on a development
machine, install Playwright locally and its Chromium browser, then run
`npm run test:ui`. It is not needed at runtime. The previous browser test could not run
in the build environment because the Chromium wrapper was installed but the underlying browser executable was absent. The smoke test includes project search, recent activity, responsive layout at seven window widths, appearance changes and reload persistence. Browser execution remains pending because Chromium is unavailable in the build environment. The JS
modules have passed syntax checks; actual UI rendering and the Windows/macOS launchers still need real-device validation. A GitHub Actions workflow is included for Windows, macOS and Linux with Node 22/24; it has not been executed in this environment.

## Next implementation milestone

- Native streaming provider adapters for Windows, macOS, and Linux.
- Provider-specific enumeration that avoids unnecessary hydration.
- Stronger crash-safe transfers, backup retention/storage controls, and optional three-way merge workflow.
- More robust rename pairing, durable deletion tombstones and an optional restore-to-original workflow.
- React/TypeScript desktop shell, system tray, service and installer after
  the native provider is reliable.

The existing standalone CLI is still included; see CLI-REFERENCE.md. Its
default configuration supports the same storage mode names and exclusion guardrails. CLI --apply still performs its own fresh scan without a saved preview ID; the reviewed-plan requirement is specific to the management console.
This is an early development build, not production-ready sync software.
