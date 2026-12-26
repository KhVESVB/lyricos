# LyricOS · Church songbook

**ХВЄ (Солотвино, Великий Бичків)**  
**Creștini de Credință Evanghelică (Slatina, Bocicoiu Mare, Strâmtura)**

GitHub-ready **development preview**, version 0.1.0. This is a functioning static build, not a certified production release. The library contains the 89 entries imported from the church’s supplied song archive. Four original demonstration entries are retained only in tests/fixtures. Confirm rights clearance for public display and offline use before distributing the site.

## Start here

1. Read [GitHub upload guide](docs/GITHUB_UPLOAD_GUIDE.md).
2. For a local preview, install Node.js 22 or newer, then in this folder run:
   ```sh
   npm test
   npm run build
   npm run serve
   ```
   Open http://localhost:4173. No dependencies to install.
3. For direct, local song editing (no online write permission):
   - PowerShell: `$env:AUTHOR_LOCAL='1'; npm run admin`
   - macOS/Linux: `AUTHOR_LOCAL=1 npm run admin`
   - Open http://localhost:8787. Create/edit song, download JSON, place it in `content/songs/`, commit to GitHub.
4. For online invitation-only passwordless email sign-in and direct publishing, see [secure admin setup](docs/ADMIN.md). The separate Cloudflare Worker requires a configured D1 database, Cloudflare Access application with One-time PIN and repository-scoped GitHub App. The service is not live until configured and tested. Do NOT upload secrets to the Pages repository.

## Files

- `content/church.json` — exact church branding and optional admin URL.
- `content/songs/*.json` — one file per song, translations/lyrics/chords together; file name = immutable ID.
- `content/taxonomy/` — 22 fixed categories and thematic tags.
- `src/` — text-only browser application, styles, functional app icon, offline service worker.
- `lib/model.mjs` — content validation, multilingual search, chord and text-import logic.
- `build.mjs` — dependency-free static site generator.
- `admin/` — local visual editor and separately deployable email-authenticated Cloudflare Worker (unconfigured).
- `.github/workflows/deploy.yml` — tests, build, automatic GitHub Pages deployment on main.
- `tests/` — automated Node unit, build and lightweight DOM-render tests.
- `docs/SPECIFICATION.md` — approved 35-decision product baseline.
- `docs/STATUS.md` — current implementation coverage, limitations and launch gates.

## Publishing content

The simplest route is to use GitHub's repository editor or download JSON from the visual local editor. Commit or push changes to main. The GitHub workflow validates and deploys. Never commit drafts, personal data or credentials to a public repository. Verify GitHub Pages' live address and deployment green check after every change.

The source uses JSON rather than Markdown front matter; both were permitted in the original architecture and JSON enables a small dependency-free build. IDs/slugs must stay stable. Use GitHub revert/history to restore content. Details in [content guide](docs/CONTENT.md).

The public site does not need Node.js running after build; everything serves as static pages. Visitor collections, favourites and settings are device/browser-local. Noindex is not privacy. Do not publish copyrighted lyrics or chord charts without authorization for the intended uses. Offline files may persist on users' devices until updated.

**Powered by LyricOS**
