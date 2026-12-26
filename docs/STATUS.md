# Development preview — coverage and release gates

This package is intended to be uploaded to a GitHub repository for development and test deployment. It is not production-complete and should not be represented as meeting every specification acceptance criterion. One final public launch remains the goal. The exact master specification is retained in SPECIFICATION.md.

## Verified in this environment

- Dependency-free Node build for / and /lyricos/ project base.
- 13 automated tests: category catalogue, schema, cross-language lyric/metadata search, typo/diacritic handling, chord transposition, ChordPro alignment, text import, invalid IDs/section order, static route/offline manifest and route rendering (tests group several checks).
- 89 supplied song entries in the deployed library and 22 categories; 190 generated routes including separate projector. Four original demonstration entries remain only as test fixtures.
- Lightweight DOM harness renders Home, all 10 main destinations, song detail and presentation route; this does not verify layout or real browser APIs.
- Local-only admin server HTTP smoke test: editor assets/session available, attempted publishing denied.
- No credentials or admin code in the public dist output.
- Actual browser launch was blocked (missing Chromium executable); no visual screenshot inspection, live PWA, keyboard, projector, or screen-reader verification. GitHub Actions and public songbook deployment have run successfully; real Cloudflare Access OTP and the separate GitHub App authentication remain to be tested in production.

## Scope status

| Module | Implemented in preview | Remaining checks or gaps before public launch |
|---|---|---|
| Songbook | UA/RO interface, UA/RU/RO lyrics, all navigation screens, title rows and language indicators, metadata, category/theme/author/Scripture filters, church header, local favourites and collections | Bilingual review of UI strings; structured Scripture aliases/ranges and richer metadata overrides; search highlight of normalized/fuzzy matches only exact literal spans currently; stronger search ranking/large-library tests and contextual navigation for general filtered lists. |
| Reader | Font/alignment/theme, full reading view, scroll, wake request, copy/share/print, metadata, bilingual pairing and layout, collection context | Test wake-lock/print/share/fullscreen on real devices, normal reader does not use browser fullscreen API (distraction-free layout); ensure preferences and list order cover all cases. |
| PWA | Static routes, manifest, versioned precache, SW complete library and status/update | Real browser install, quota handling, atomic update/fallback and offline recovery testing; automatic download on installation, not selective download; no explicit removal UI. |
| Projection | Local separate window, BroadcastChannel, live/next preview, single/dual mode, playlist and section order, blank, keyboard arrows, line chunking and text settings, size fitting | Actual projector validation, output acknowledgement display/reconnect and multi-operator hardening, line-fit for extremely long content, collection per-entry bilingual language handling; custom order and sequence UX remains basic. |
| Musician | Optional ChordPro, transposition, lyrics and chords, key reset/preferences/playlist keys, notation, capo, BPM/time signature, silent beat, print, supported guitar shape references and piano pitch-class indicator, HTTPS recording links | Verify all chord suffixes, slash/altered chords, chart anchor rendering after wrap, actual instrument diagrams (guitar text shapes only, limited supported piano types), per-song arrangements and metronome accents beyond four beats; unsupported chord types display no guaranteed fingering. |
| Admin | Structured section editor, translation tabs, metadata fields, pasted-text parser, local JSON draft/export, optional authenticated publishing service source, role checks, SHA conflict, tag creation API, admin delete/unpublish | Real email login and GitHub App integration test required, private secret store and hosting, D1 role database, security review/rate limits, duplicate detection across songs, richer validation, draft recovery with current SHA, publication status beyond commit receipt, site settings UI, revision restore via GitHub rather than dashboard. |
| Deployment | GitHub Actions workflow, static build noindex, project base, ID and stable slug | Pages deployed; admin hosting setup, test build failures and recovery, verify noindex behavior, production assets and rights. |

## Implementation decisions deviating from proposed stack

The specification proposed Astro/React/Tailwind and Markdown. The package uses a small dependency-free Node static generator, native ES modules and CSS, JSON song files, local browser storage and platform APIs. JSON was in the original architecture options and enables direct file editing and validation. It avoids npm dependencies for a local church and preserves GitHub as source of truth. These are recommended implementation choices, not previously approved changes to scope. The sample texts are original illustrative examples, not church song data. No real audio, recording, protected song lyrics, album art, thumbnails or images are shipped (functional PWA icon only).

Next: upload source, test on local GitHub Pages, resolve all remaining acceptance gaps, configure and review admin service, replace demo content with licensed/authorized church library, perform real device and projector UAT, then approve one integrated public launch. Public GitHub test deployment is public even if not indexed; do not include real rights-uncleared material.


## Online admin update
The invitation-only Cloudflare Access email OTP / D1 implementation is in admin/worker. The local Node editor remains download-only. Online login and publishing require private setup and a live integration test; the public About link stays disabled until the verified HTTPS origin is configured. See [ADMIN.md](ADMIN.md).
