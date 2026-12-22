> Version 0.3: Built-in exclusions are selectable. Set `builtInExclusions`
> to an array of catalog IDs (see `web/exclusions.mjs`), omit it for legacy
> defaults, or set it to [] to disable them all. Custom exclusions are additive.

# Project Folder Sync — version 0.1

A small dependency-free Node.js prototype for synchronizing one local project
folder with its corresponding cloud drive folder. Uses periodic
scans, SHA-256 hashes, and a persistent baseline. It does not call provider
APIs; your cloud storage client handles cloud transfer separately.

## Requirements

- Node.js 22 or newer (tested with Node.js 24 on Linux).
- Two existing, separate folders accessible as normal filesystem directories.
- Store this program and its configuration outside both folders.
- On your operating system, use a cloud drive folder that is accessible locally and verify
  your cloud client is connected and finished syncing before the first run.

## Quick start (PowerShell)

1. Extract the ZIP, for example to C:\\Tools\\ProjectFolderSync.
2. Open PowerShell in that folder.
3. Run `Copy-Item config.example.json config.json`.
4. Edit config.json: set the absolute local and cloud project folder paths.
   Forward slashes in Windows paths avoid JSON escaping.
5. **Use two disposable test folders first** and put a test file in each.
6. Run these commands:

    node sync.mjs
    node sync.mjs --apply
    node sync.mjs --apply --watch

The first is read-only; it prints intended actions. The second performs one
reconciliation. The third repeats reconciliation every intervalSeconds until
Ctrl+C. No npm install is necessary. You can run the automated checks with
`node --test sync.test.mjs`.

After verifying test folders, extract a separate fresh copy of the program
and configure your actual projects. Each program/config directory supports
one folder pair. Keep your actual projects backed up separately and review
the first dry run before applying.

## Behavior

- Files existing on only one side and not previously synchronized are copied.
- Identical files are recorded as a shared baseline when applied.
- When both exist and one side changed since that baseline, copy the change.
- If both versions differ and there is no baseline, or both diverge from
  the baseline, log CONFLICT and leave both untouched.
- If a previously synchronized file disappears from one side, log MISSING
  and leave the surviving version untouched. Restore the missing copy
  manually if desired. No synchronized project file is automatically deleted.
- Unique identical-content possible renames are held for explicit review in the management console; CLI apply cannot approve path changes. Set detectRenames to false for new-file/missing-file behavior. Empty folders are not mirrored.
- Case-only path collisions are reported and skipped.
- If a scan fails, that pass stops. Watch mode retries on the next cycle.
  Files remaining on either side are discovered when access returns.
- Overwritten destination contents are backed up under
  .project-sync-state/backups, outside both roots. There is no automatic
  backup pruning; inspect these regularly for storage use.
- Default exclusions cover common dependency/build/cache folders, .git,
  .env, .env.* (except .env.example), .log and .tmp. Additional exact
  directory/file names may be added in config.json. Exclusions are matched
  case-insensitively and apply at any depth. No glob or .gitignore parsing yet.
  Review your projects for other secrets (keys, certificates, credentials).
- Symlinks, junctions and unsupported entries stop a scan unless excluded.
  This is not intended for hostile or concurrently manipulated filesystems.

## Resolving conflicts

Stop the service. Inspect both versions and make a separate backup before
editing either. Merge or choose the desired content, then make both files
identical; the next apply pass records that content as the new baseline.
Use your Git repository and backups for version control and recovery.

## State and troubleshooting

The state folder is created next to the configuration on the first apply.
Do not delete state.json to clear a conflict; doing so loses the baseline.
Only one apply process can run at a time. If a crash leaves run.lock behind,
verify there is no running sync process before manually removing the lock.
A pair of roots cannot be changed with an existing baseline. Configure a
new independent program directory for a new pair.

## Known limitations

This is a prototype rather than a production sync service. Polling hashes
all included files every pass; large trees, large binary assets and streamed
cloud files can be slow or use bandwidth. No OS service or tray app yet.
No automated deletion, offline queue database, CLI GUI,
notifications or per-project .syncignore files. The local backups have no
retention policy. Temporary copies and pre/post-copy hash checks reduce but
cannot eliminate concurrent write races; some filesystem providers may not
support replacement semantics or may briefly expose a partial new file.
Keep independent backups, avoid simultaneously editing the same file on
multiple devices, and test on your actual filesystem before using valuable
projects. The automated tests run on local Linux directories, not individual cloud storage clients
or the other target operating systems. The provider's cloud sync status is
not monitored by this program.
