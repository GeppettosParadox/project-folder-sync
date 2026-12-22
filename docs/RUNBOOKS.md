# Operational runbooks — v0.11
> Baseline v0.11 reference. See [0.12 release validation](RELEASE_VALIDATION.md) for changes and current test/build status.

**Audience:** Developers, local operators and maintainers. Always test with disposable roots and keep independent backups. Do not expose local service URLs or tokens. Preserve configuration/state during troubleshooting; deleting the baseline can reclassify previously tracked missing files as new.

## R01 — Start and first sync

**Windows packaged:** extract the complete x64 ZIP, keep all runtime files inside the unpacked directory, run Project Folder Sync.exe. Existing browser and desktop editions share data and must not run together.

**Source browser:** from repository root `node --version`, then `npm start` (no install needed). Open the complete private URL if the browser is not launched. Leave terminal running; use Ctrl+C for graceful shutdown.

**Source desktop:** with maintained Node 22.12+ or 24, `npm ci`, then `npm run desktop`. Electron binary is downloaded by the tooling. Do not place source or build output in linked roots.

**First verification:**
1. Create two separate disposable directories.
2. Link both as Mirror; verify exclusion checklist and decline any unnecessary hydration.
3. Create a harmless test file and a test dependency folder (node_modules).
4. Preview and inspect the directional copy. Apply reviewed plan.
5. Verify destination bytes and absent dependency folder; create a different file on the cloud side, repeat.
6. Test a differing edit on both sides; confirm it remains a conflict, not an automatic winner.
7. Enable watch with a fresh reviewed plan; modify one test file and wait until next pass. Stop normally; verify status idle and copies.

Escalate if any unreviewed destructive action occurs. Stop both provider and app changes where practical and preserve evidence.

## R02 — Stop, upgrade, rollback

1. Stop active pair tasks using Stop; wait for idle. A storage measurement may need to finish before changing settings.
2. Quit and stop synchronization from the tray or native close prompt; in browser mode Ctrl+C in the original terminal. Wait for application process exit.
3. Copy private state to a separate backup location while all writers are stopped (whole ProjectSync directory including config, baseline, journal, backup manifests and backup bytes); independently back up both linked roots. Do not upload state or recovery copies unintentionally.
4. Extract new version outside linked folders. Launch only one edition and confirm existing project configurations. Preview again.
5. Rollback application files separately if necessary. Check schema compatibility before reopening older source with newer state. Do not blindly overwrite current baseline with old state after changes. Reconcile both roots and saved state first.

Watch does not automatically resume across app restarts. Archiving retains configuration and recovery; relinking creates a fresh baseline.

## R03 — Startup error EEXIST app.lock or run.lock

**Symptom:** another running instance or stale lock after abnormal exit. Lock contains PID text, not a URL. Never delete it simply because startup fails.

Windows PowerShell (app-level path; use the actual failing path if different):
```powershell
$lock = Join-Path $env:LOCALAPPDATA 'ProjectSync\app.lock'
if (Test-Path -LiteralPath $lock) {
    $ownerPid = (Get-Content -LiteralPath $lock -Raw).Trim()
    if ($ownerPid -match '^\d+$') {
        Get-CimInstance Win32_Process -Filter "ProcessId = $ownerPid" |
            Select-Object ProcessId, ExecutablePath, CommandLine
    } else {
        Write-Warning "Lock contents invalid; investigate before removal."
    }
}
```

A PID may be reused. Inspect process identity; find an existing native tray process or original browser terminal. Stop cleanly through UI or Ctrl+C and wait. Also check for other sync processes (CLI with overlapping roots). If uncertain, stop and seek help rather than deleting the lock. Only after confirming no owner or overlapping writer exists, preserve the stale lock and remove **that one lock file**; then preview again.

```powershell
# Execute only after the checks above and after stopping all relevant writers.
Copy-Item -LiteralPath $lock -Destination ($lock + '.stale-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
Remove-Item -LiteralPath $lock
```

For a project-level run.lock, locate the exact pair state directory from the error and perform equivalent owner checks. On macOS/Linux inspect the PID with `ps -p <pid> -o pid,command` after reading the known lock. Avoid kill-all commands. Preserve baseline and backup-index. If a hard crash left internal staging files, follow R07 before a new apply.

## R04 — Stale preview or conflicting edits

**Symptom:** "files or baseline changed after preview", non-actionable review or conflict.
- Do not retry with an old plan ID. Stop editing/provider activity temporarily if possible.
- Preview again; review path, local/cloud/base hashes and direction.
- For different versions, use Compare versions if valid UTF-8 and within limits; otherwise inspect separately with trusted local tools.
- Choose Keep local/cloud only after confirming the intended winner. A backup of the replaced version should appear under Activity & recovery.
- Or merge externally on both sides, preview and verify equal state.
- For missing tracked files, preserve survivor; restore manually as appropriate. Automatic deletion is disabled.

Every manual resolution invalidates the preview. Run another preview before any further apply.

## R05 — Reviewed rename/removal

Default rename detection is enabled, reviewed removals disabled. A valid unique same-content rename can be held for review; enabling removals permits only an unchanged surviving file to be individually approved. Never approve solely from a filename. Inspect old path, new path, affected side and backup availability. The cloud provider may propagate an explicit removal after it sees the change.

After approval verify new path (rename), old-path backup and new preview. If the operation reports an interrupted removal or staged path, preserve it and follow R07. If a file reappears later, it may be treated as new because durable deletion tombstones do not exist.

## R06 — Recover a version

1. Stop the link, open Activity & recovery → Recovery versions (also available for archived pairs).
2. Search the known relative path; inspect side, date, reason, size and SHA-256.
3. Select Recover copy and confirm. The application writes a new unique directory under recovered, not either project folder.
4. Verify the output path and content; compare with current files. Legacy entries only verify consistency of the current backup, not recorded original hash.
5. To restore to a linked root, manually review the recovered file while sync is stopped, make an independent backup, then place the chosen version and preview. Never automatically replace the active file.

Integrity failure: preserve suspect backup and manifest, do not edit recorded hash. Use independent backup/version history if available.

## R07 — Interrupted copy, full disk or partial apply

1. Stop watching; quit gracefully. Check both roots and app-state disk capacity.
2. Preserve both roots plus app state; note error/paths and journal. Verify no stale owner before lock recovery.
3. Internal .project-sync-tmp-* files may remain after a crash or staged deletion failure. Do not bulk delete them. Compare to original and recorded backup hash; retain unique bytes in a separate safe directory.
4. Inspect last baseline and backup manifests. Some earlier files may have synchronized; no global transactional rollback exists.
5. Correct disk space, path permission, destination lock or provider state. Resume by previewing, not forcing apply.
6. If state is invalid/mismatched, preserve it, verify independent backups and consider archiving/relinking only after explicitly reviewing how a fresh baseline changes decisions.

Recovery storage can grow indefinitely; do not manually prune backup bytes independently of manifests without a documented backup/retention plan.

## R08 — Cloud stream mode, offline or path changed

- Check cloud client is running, authenticated, appropriate folder path accessible, and actual availability mode matches selected mode. App settings do not change provider settings.
- If Stream: full-file hash scans, including preview, may hydrate all included files. Confirm disk/bandwidth availability and explicit consent, or choose a suitable mirrored folder.
- A blocked root/redirection, unavailable virtual drive, non-excluded symlink or special entry stops scan. Do not bypass safety checks; exclude unsupported dependency links or choose safe roots.
- If cloud client changes path, stop, archive old link and preserve baseline/recovery; inspect new path and establish a fresh preview.
- Verify cloud client's own remote transfer status separately. Local app counts never prove upload completion.
- Local Stream cannot sync in this build. Select Local Mirror or await a native provider adapter.

## R09 — Excluded files still present or unexpected storage

Check exclusions selected, name rule and side. Rules match every depth and never purge old copied files. A previously synced exclusion remains on either side until the operator removes it after independent verification. Use Storage analytics (metadata only) and examine included/excluded bytes and partial flags. It measures logical local path sizes, not compressed space or remote quota. Backup storage is separate and unbounded. Keep secrets out of both synced roots via appropriate config and separate credential storage.

## R10 — Desktop window or tray troubleshooting

If window not visible: check Windows taskbar/system tray and double-click the tray icon or Open action. A second desktop launch should focus the first instance; browser lock still prevents another engine. Resize, maximize and restore on test monitor. Quit allows active passes to finish; hidden tray keeps sync running. If tray unavailable, close prompt offers quit and cancel. Check OS notification area and supported runtime. For a bad geometry file, after app exits, back up its Electron userData/window-state.json before resetting only that file; do not remove project state. If executable is blocked by endpoint security, stop and consult policy; do not disable protection.

## R11 — Development, packaging, release

From maintained Node environment:
```sh
npm ci
npm test
npm run build:win:dir
```
For NSIS installer use `npm run build:win` on Windows. On native macOS and Linux use respective package commands. The v0.11 Windows unpacked output was built cross-host; NSIS failed at Wine-dependent step. Do not distribute incomplete installer. Preserve required runtime files. Inspect generated app archive content and artifact hash; scan/audit dependencies and artifacts, test on clean OS, sign and notarize as required before public release. CI scripts are templates present in source; publication and execution are not assumed.

## R12 — Incident report / escalation template

Include app version, OS/build/architecture, source vs packaged, relevant mode/provider, reproducible steps using disposable fixture, expected vs actual behavior, sanitized error, current status and whether data may have changed, verified backup availability and logs limited to relevant lines. Never include private URL/token, credential files, full personal paths or confidential project bytes. For actual data inconsistency, prioritize preserving files and backup before trying a code fix.
