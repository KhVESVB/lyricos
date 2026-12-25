# LyricOS — GitHub upload and setup guide

Version 0.1.0 · Development preview · Windows-friendly instructions

## Before you start

Download and extract the ZIP. The folder named `lyricos` contains the actual repository; inside it is `package.json`, `content`, `src`, `admin` and the hidden `.github` folder. Do not upload the ZIP as one file. This package contains demonstration texts and is not ready for congregation-wide launch. The public site and public repository are visible to anyone, despite noindex. Review rights and the project status before enabling a public site. There is no real GitHub account connected yet, and credentials are intentionally absent.

## Recommended: GitHub Desktop (Windows or macOS)

1. Install GitHub Desktop from https://desktop.github.com/ and sign in to the church-controlled GitHub account. If needed, install Git from https://git-scm.com/downloads.
2. Open the extracted `lyricos` folder in Windows File Explorer (the folder containing package.json). In the address bar type `powershell` and press Enter.
3. Initialize the repository locally:
   ```powershell
   git init -b main
   git add .
   git commit -m "Initial LyricOS development preview"
   ```
   If Git asks for identity, use your own name and GitHub-associated email, or the GitHub no-reply email configured for your account:
   ```powershell
   git config user.name "Your Name"
   git config user.email "your-email@example.org"
   git commit -m "Initial LyricOS development preview"
   ```
4. Open GitHub Desktop → File → Add Local Repository → Choose the exact extracted `lyricos` folder → Add Repository.
5. Click Publish repository. Name it `lyricos` (recommended). Choose the church owner/organization if established. Add a short description. If you intentionally want free public GitHub Pages hosting on an eligible GitHub Free plan, choose a public repository (uncheck Keep this code private). Review whether public source is acceptable first: song text and history are accessible. Private-source Pages hosting may require an eligible paid plan. Do not include credentials or private drafts.
6. Click View on GitHub. Confirm repository root visibly contains `package.json`, `build.mjs`, `content`, `src`, `admin`, and `.github/workflows/deploy.yml`. If you see only one folder called lyricos, you uploaded the wrong level.

## Enable GitHub Pages

1. On your repository's GitHub page, select Settings → Pages.
2. Under Build and deployment, choose **GitHub Actions** as the source, not Deploy from a branch. The package already contains its workflow, so do not add another template.
3. Open the Actions tab → Validate and deploy LyricOS. If the first execution failed because Pages was not enabled yet, run the workflow manually (Run workflow → main) or rerun failed jobs.
4. Wait for the build and deploy jobs to finish successfully.
5. Return to Settings → Pages, open the published URL. For a typical repository named lyricos, GitHub displays an address like:
   ```text
   https://YOUR-GITHUB-OWNER.github.io/lyricos/
   ```
   If the repo is YOUR-GITHUB-OWNER.github.io the workflow uses root base path instead. A custom domain requires separate Pages and base-path configuration; do not assume any domain is registered.
6. Inspect the public site. Test both interface languages, sample songs, search and controls; see the launch tests below.

**No separate paid hosting is necessary for the public static site.** The online administration feature does require a separate trusted HTTPS service; the optional local editor works without that service. GitHub plan and external admin provider costs must be confirmed before choosing them.

## Alternative: command line after creating an empty repository on GitHub

On github.com → New repository → choose owner/name (e.g. lyricos), visibility. Do not initialize README, .gitignore or licence because these files are already local. Then in the extracted folder (Git installed):

```powershell
git init -b main
git add .
git commit -m "Initial LyricOS development preview"
git remote add origin https://github.com/YOUR-GITHUB-OWNER/lyricos.git
git push -u origin main
```

Replace YOUR-GITHUB-OWNER with your actual username or organization. Git may ask you to authenticate using Git Credential Manager. Never paste an access token into a source file. If you previously initialized or added a remote, use `git status` and `git remote -v` before changing anything. Follow the Pages setup above. GitHub Desktop is easier for ongoing updates.

## Adding songs after setup

Option A: simplest for technical administrators — create or edit JSON in `content/songs` and commit. Use an existing demo file as structural reference, change the ID/slug/title/lyrics, retain the language-specific section IDs and default order. Do not copy demo lyrics to real song files. New ID must match filename. Remove demo files after replacing them with approved content. No song number is displayed publicly.

Option B: visual authoring without a server — install Node.js 22+ (https://nodejs.org/), open PowerShell in the project, run:
```powershell
$env:AUTHOR_LOCAL='1'
npm run admin
```
Open http://localhost:8787. Add a song, add translations, paste lyrics, review section detection, add chords if authorized, validate, download JSON. Move the downloaded JSON into `content/songs` (overwrite only the exact song ID you intended to edit). In GitHub Desktop review changes, commit to main, Push origin. The local tool cannot write to GitHub.

Option C: secure editor direct publishing — set up the separate GitHub App service described in `docs/ADMIN.md`. With it configured and verified, Editors and Administrators can commit via the web editor; only Administrators can unpublish/delete. GitHub Pages itself cannot safely perform server-side authentication. Never bypass this with embedded tokens or shared passwords.

Every valid push to main rebuilds automatically. A failed validation must not replace the last good deployment. Check the Actions tab before assuming the new song is online; refresh the application and its offline library. Keep old IDs/slugs stable; use Git history for recovery.

## Local preview (optional)

Install Node.js 22 or newer. In the extracted folder run:
```powershell
npm test
npm run build
npm run serve
```
Open http://localhost:4173. Stop the server with Ctrl+C. No npm install is needed because the project uses standard Node/browser APIs. If npm is blocked by PowerShell execution policy, run `npm.cmd test`, `npm.cmd run build`, `npm.cmd run serve` rather than loosening system policy.

## Install/offline and church use

On a supported browser open the live site; use browser menu Install app or Add to Home Screen. Allow the service worker to finish downloading the entire published library. In Settings select offline status check; wait for the ready message. Disconnect internet and test a song you have not opened before, search, chords and a playlist. Connect the projector; launch Projection from the songbook/collection, click Open projector, move the new window to the second monitor and use F or double-click to enter fullscreen. Use arrow keys and B for blank. Verify output independently; do not rely solely on preview.

## Required pre-launch checklist

- [ ] Confirm church GitHub owner/visibility and rights for any public source, lyrics, translations, chord charts and offline use.
- [ ] Replace all demo songs; verify exact branding/terminology and metadata.
- [ ] Verify GitHub Actions deployment and all 20 generated preview routes / noindex on Pages.
- [ ] Mobile/desktop browser visual check, fonts, line wrapping and localization.
- [ ] Actual offline download, cache update, reopening previously unseen song, search and chord tools.
- [ ] Test projector on actual church laptop plus second display; test bilingual long sections, blank, reconnect.
- [ ] Test editor import, GitHub App login, role assignment, direct editor publishing, forbidden deletion/unpublish, administrator restore, concurrent edit, expired/revoked session.
- [ ] Confirm full approved scope and outstanding issues in STATUS.md before one public launch.
- [ ] Train church administrators, editors and worship operators.

The package is a development preview, not the completion of all release acceptance tests. The full specification is in docs/SPECIFICATION.md.

## Official references

- GitHub Desktop publishing an existing project: https://docs.github.com/en/desktop/adding-and-cloning-repositories/adding-an-existing-project-to-github-using-github-desktop
- GitHub Pages custom workflows: https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages
- GitHub Pages publishing source: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
