# How to use Project Folder Sync

This illustrated guide is for beginners. The diagrams show the intended workflow and example data; they are not live application screenshots. Use two empty/disposable folders first. Keep independent backups of important work.

## 1. Install or launch

**Windows portable:** download the ZIP from the project's GitHub Releases. Right-click → Extract All. Open the extracted folder and run `Project Folder Sync.exe`. Keep every bundled file and folder together. Do not place the app inside a folder you intend to sync. Only run trusted builds; unsigned beta builds may be blocked by your OS. 

**Source:** install maintained Node.js 24; open a terminal in the extracted source and run `npm start`. Keep the terminal open and use the private URL printed there. Do not share that URL. For the Electron desktop shell run `npm ci` then `npm run desktop`. macOS/Linux users can use source mode while platform releases are being validated.

## 2. Create two existing project folders

Example: a React app on Windows.
- Local workspace: `C:\Dev\my-app`
- Cloud workspace: `G:\My Drive\Projects\my-app` (example only; use the actual path from your provider).
- OneDrive example: `C:\Users\YOUR_NAME\OneDrive\Projects\my-app`.
- macOS: `/Users/YOUR_NAME/Dev/my-app` and a separately located folder inside your provider's actual synced directory.
- Linux: `/home/YOUR_NAME/dev/my-app` and a separate accessible folder maintained by your cloud client.

Create both folders using Explorer/Finder first. They must not overlap or be nested. Avoid linking an entire volume, profile, this application's own source, or its data directory.

![Two separate folders with only allowed files copied](images/01-link-folders.png)

## 3. Link a project

1. Click **Link project** (or **Link your first project**).
2. Enter a descriptive project name, such as `My React app`.
3. Paste the two absolute folder paths in **Local folder** and **Cloud drive folder**.
4. Leave both modes at **Mirror** for your first test; make sure the cloud client itself has the folder available offline.
5. Choose the interval (10 seconds is reasonable for a small example; use longer intervals for large projects).
6. Expand **Additional exclusions** and review the checkboxes.
7. Click **Save link**.

The application's modes do not reconfigure your provider. Cloud Stream requires the provider's on-demand feature and an acknowledgement that scans may download all included files. Local Stream is an unavailable future capability; it prevents syncing.

## 4. Configure exclusions

![Illustration of exclusion rules](images/02-exclusions.png)

Checked means skip matching files in both directions. Use **Recommended** to restore the catalog defaults. Choose individual rules or groups, and add custom single names as needed. For example:

| Item | Suggested setting for Node projects | Why |
|---|---|---|
| node_modules | Exclude | Rebuild with npm ci |
| dist, build, .next | Exclude as applicable | Regenerate from source |
| .env and credential rules | Exclude | Reduce accidental copying; not a secret scanner |
| package.json, package-lock.json | Include | Recreate dependencies reliably |
| src, public, README.md | Include | Source and assets |
| .git | Decide deliberately | Git is separate source control; avoid syncing live Git metadata unless you understand the risk |

Custom directory example: add the single name `generated-cache`. Custom exclusions are names, not arbitrary gitignore globs. Exclusions do not remove copies already in the cloud. Review them manually before any cleanup; never rely on exclusions alone for secrets.

## 5. Preview and synchronize

![Preview and review flow](images/03-preview-sync.png)

In your local test directory, create `hello.txt` containing "Hello from local". In your cloud test directory, create `cloud-note.txt` containing "Hello from cloud".

1. Click **Preview**. Wait until it completes.
2. Open **Review files** to inspect directions and any blocked, missing or conflicting entries.
3. Verify one file is going to cloud and one to local. Preview does not copy project files.
4. Click **Sync once** and approve the reviewed plan. Confirm both folders now contain both files.
5. Modify one file in one folder; preview and sync again. Verify updated contents.
6. Click **Preview** again, then **Start watching**. The first plan must still match; subsequent watch passes are automatic. Click **Stop** to end watching. An unexpected failure stops the job; resolve the issue and preview again.

The app reports filesystem copy results, not the provider's actual upload completion. Check your provider indicator independently.

## 6. Resolve a conflict and recover a copy

![Explicit conflict choice and recovery](images/04-conflict-recovery.png)

With both files matched from step 5, stop watching. Change `hello.txt` differently in each folder. Run a fresh preview.
- **Review files** shows a conflict. Select **Compare versions** for supported text.
- Choose **Keep local** or **Keep cloud** only if you understand which file will be replaced. A verified backup is made before replacement.
- Alternatively merge manually in your editor, then preview again.
- Open **Activity & recovery → Recovery versions**. Select the backup and **Recover copy**. The recovered file is written under a separate local recovery folder; it is not automatically restored into a linked folder.

## 7. Rename and removal

Automatic removal is disabled. A unique matching-content rename may be proposed. A missing file is held for review. If reviewed removals are enabled in Settings, only eligible unchanged surviving versions can be explicitly removed after a verified backup. Never use a real project for your first test. Review the current plan and check both roots before approval.

## 8. Check storage, stop, update

Open **Storage analytics** while idle to inspect included and excluded logical bytes. This does not calculate cloud quota. Stop sync before changing settings. In desktop mode, closing can keep the app in its system tray or quit; **Quit and stop synchronization** is the safe way to exit. In browser mode, use Ctrl+C in the hosting terminal; closing the tab does not stop the engine.

Before updating, quit the old build and back up app data independently. Do not copy runtime state into the source repository. If a startup error lists a recorded PID, first verify whether the old process is still running. See the [runbook](RUNBOOKS.md) or [development reference](DEVELOPMENT_AND_REFERENCE.md) before manual lock recovery. Never delete live locks.

## 9. Get help

Use [troubleshooting and runbooks](RUNBOOKS.md). For ordinary bugs, open an issue with your app version, OS, provider and disposable reproduction steps. Never attach real projects, credentials, session URLs, or recovery contents.
