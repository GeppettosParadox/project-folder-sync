# GitHub publishing guide — Project Folder Sync

## One repository is enough

Create **one public repository**, `project-folder-sync`. Source, documentation, issues, contributions, CI, benchmarks and downloadable releases belong in this one repository. No separate executable, docs, or website repository is required. The Releases area stores binary attachments separately from Git history.

## 1. Extract and review the source ZIP
1. Extract the GitHub source ZIP to a directory outside your cloud-linked projects (e.g., `C:\Dev\project-folder-sync`).
2. Open the extracted project folder in VS Code.
3. Read README, RELEASE_VALIDATION, SECURITY and LICENSE. Confirm the MIT license and copyright attribution are suitable for your own source/assets. Replace the copyright holder with the correct legal name if desired before publication.
4. Confirm `.github/workflows`, `.gitignore`, package-lock.json, README, LICENSE, docs and source are present. Do not put downloaded EXE ZIPs, node_modules, user configuration or recovery backups into the Git repository.
5. Open PowerShell and run `npm test` with maintained Node.js. Use disposable test roots only.

## 2. Create the GitHub repository
1. Sign into GitHub; go to https://github.com/new.
2. Choose your personal account as Owner.
3. Set Repository name to `project-folder-sync`.
4. Description: "Local-first, developer-focused bidirectional project folder synchronization."
5. Set Visibility to Public (or Private temporarily while validating).
6. Do **not** initialize README, .gitignore or license; the ZIP already includes these.
7. Create repository. Copy its HTTPS URL.

## 3. Push your source through VS Code's terminal
From the *inner folder that contains package.json and README.md*, not its parent:

```powershell
git init -b main
git add .
git status --short
git diff --cached --stat
git commit -m "Initial public beta release"
git remote add origin https://github.com/YOUR-USERNAME/project-folder-sync.git
git push -u origin main
```

Replace YOUR-USERNAME with the account you selected. Authenticate through Git Credential Manager or GitHub CLI if prompted. Do not place tokens in command history or the remote URL. Review staged files before commit: stop if any private configuration, dependencies, app backups, installers or secrets appear. If git needs your name/email, set repository-local `git config user.name "Your Name"` and `git config user.email "YOUR-GITHUB-NOREPLY-EMAIL"` (use your GitHub settings to obtain the exact address).

Alternative: use GitHub Desktop to initialize an empty local Git repository in the extracted folder, commit all reviewed files and publish it to the same account. Prefer terminal for retaining hidden files. Do not drag the source ZIP itself into the repo.

## 4. Repository settings
- Settings → General: enable Issues and Discussions if you want community feedback.
- Security tab: enable private vulnerability reporting if available; check Dependabot alerts. Confirm a private reporting mechanism.
- Settings → Rules / Rulesets (or Branches): optionally require pull requests and passing checks for main after the initial push. Avoid imposing review requirements you cannot meet as a solo maintainer.
- On repository home, edit About: description, topics such as `file-sync`, `developer-tools`, `electron`, `local-first`, `open-source`, `windows`.
- Verify README links and illustrated usage guide rendered correctly.

## 5. Run automated checks and build artifacts
1. Open Actions → Cross-platform test matrix. It should run after the push.
2. Review every platform job and browser test; if any fail, fix/retest before release. A passing unit matrix is not native-app certification.
3. Actions → Desktop packaging → Run workflow (main). Wait for jobs and inspect errors.
4. Open the workflow run; download the Windows artifact. Unzip its outer Actions artifact to access installer, complete portable ZIP and checksum manifest. Test both package forms on a clean Windows 10/11 system using disposable folders. For macOS/Linux, test corresponding artifacts on actual hardware/VM. Do not upload an untested installer as stable.
5. For benchmark reproduction: Actions → Synthetic benchmarks → Run workflow; download results artifact. Report host/test conditions separately.
6. CI definitions are provided, not known to have run until you push. Native unsigned packages may require signing/notarization for broad use; don't disable protection.

## 6. Create the first GitHub Release
1. From the repository home, open Releases → Draft a new release.
2. Choose tag `v0.12.0` (create tag), targeting the exact validated main commit. Title: `Project Folder Sync v0.12.0 — Public Beta`.
3. Release notes: summarize changes from CHANGELOG and disclose the limits in RELEASE_VALIDATION. Select the pre-release option.
4. Attach only validated platform assets. The Windows portable ZIP is the **full app directory**, not a single EXE. Attach matching checksum manifest. Later upload the verified installer/macOS/Linux builds if appropriate; distinguish version/architecture.
5. GitHub automatically provides source-code archives for the tag; don't attach the GitHub-source ZIP as a binary release or add binary assets to Git history.
6. Preview and publish when ready. If native launch hasn't been verified, keep the release as a draft or clearly identify it as source-only beta. Test a fresh release download.

## 7. Maintain
For each subsequent version: branch, change and test, commit and push, open PR, merge after review, update package.json/lockfile and CHANGELOG, tag and prepare a pre-release/release only after checks. Keep verified download hashes, usage documentation and release notes current. GitHub's built-in docs, Releases, Issues and Actions serve the project without extra repos.

## Official references
- https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github
- https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository
- https://docs.github.com/en/actions/concepts/workflows-and-actions/workflows
