---
title: "LyricOS — Master Project Specification"
subtitle: "Church Christian songbook · Product, architecture, design and implementation"
date: "25 December 2026"
lang: en-CA
---

**Version:** 1.0 — approved discovery baseline; proposed technical design  
**Church:** ХВЄ (Солотвино, Великий Бичків)  
**Romanian identity:** Creștini de Credință Evanghelică (Slatina, Bocicoiu Mare, Strâmtura)  
**Status:** Specification only. No website, repository, credentials or deployment has been created.

# Executive summary

LyricOS is the underlying platform for a multilingual Christian songbook serving a local church, not a commercial music service. It unifies a public text-first library, personal reading and musician tools, and a dedicated worship presentation system. Church branding is primary; “Powered by LyricOS” appears in the footer and About page.

The public songbook will run on GitHub Pages, with version-controlled song files in GitHub and automated builds after publication. Visitors need no account. Ukrainian and Romanian interface languages are independent of the preferred lyrics language (Ukrainian, Russian or Romanian). Each song has one permanent identity, multiple language versions where available and no visible song number. The complete public songbook is installable and available offline after download, including search, chords, collections and presentation. No thumbnails, album covers, photographs, backgrounds or decorative illustrations are used; functional chord diagrams and navigation icons are deliberate exceptions.

The three product modules and common administration will be developed independently against shared contracts, integrated and tested in beta, then released together. All selected features are launch scope unless explicitly described as excluded. Public access without indexing is not private access. Only appropriately authorized content may be published; recording rights information is optional by design, not a substitute for permission.

## How to read this specification

- **Confirmed (C):** user-selected requirements across the 35 discovery questions.
- **Recommended (R):** implementation choices, parameters, translations, safeguards and acceptance thresholds proposed to fulfill the requirements; not separately approved unless stated.
- **Open (O):** deployment decisions or inputs still needed; no invented domain, account, repository, licences or costs.
- IDs are stable traceability references, not priorities or song numbers. All acceptance tests are proposed verification criteria and have not been run.

# Part I — Product requirements

## 1. Audience, scope and principles

**C:** Congregants find and read lyrics on phones, tablets or computers; worship leaders plan and project songs; musicians view chords and transpose; editors create and directly publish translations; administrators maintain access, the repository and the site. One local church, no ambition to scale. Public without visitor sign-in or mandatory subscription. No external advertising, monetization, analytics requirements, multi-tenant church management, or centralized visitor database. The site must be usable in worship with unreliable connectivity.

**R:** Optimize for dependable text rendering, low administrative burden, quick discovery, large touch targets and predictable keyboard operation. Use modest local data structures instead of infrastructure intended for large services. Do not implement auto-generated lyrics or translations. Include only local church-approved lyrics, chord charts, and metadata with rights to the intended uses.

## 2. Complete decision register

| ID | Confirmed decision |
|---|---|
| D01 | Multilingual Christian songbook for a church. |
| D02 | Lyrics in Ukrainian, Russian and Romanian. |
| D03 | One song with multiple translations on the same page. |
| D04 | Interface localized in Ukrainian and Romanian only. |
| D05 | Titles only; no public song numbers. |
| D06 | Structured lyrics with verse, chorus and bridge labels. |
| D07 | Alternative titles, original title, authors/lyricists, composers, translators, year, categories, tags, Scripture references, source, copyright/licensing, date added. |
| D08 | Fixed categories, flexible thematic tags. |
| D09 | All 22 proposed categories retained (Section 4). |
| D10 | Preferred title, available language indicators, optional language filters. |
| D11 | All 12 search capabilities (S01–S12). |
| D12 | Home, All Songs, Categories, Authors, Themes, Scripture, Favourites, Song Collections, Settings, About. |
| D13 | Library dashboard homepage. |
| D14 | All 16 reading features, including subsequently added projection mode (R01–R16). |
| D15 | Adaptive dual-language layout with manual override. |
| D16 | Dedicated worship presentation system, separate operator and projector windows. |
| D17 | All 16 selected projection features (P01–P16). |
| D18 | No visitor accounts; device/browser-local storage only. |
| D19 | Simple song playlists. |
| D20 | Hybrid administration: visual dashboard and direct GitHub editing. |
| D21 | Administrator and Editor roles; both can publish directly, without mandatory approval. |
| D22 | Structured visual song editor, not a raw Markdown editing mode. |
| D23 | Manual entry and intelligent pasted-text import, not comprehensive bulk import. |
| D24 | Complete offline songbook and installable PWA. |
| D25 | Classic macOS-inspired design. |
| D26 | Independent interface and preferred song language settings. |
| D27 | Informational, optional copyright metadata. |
| D28 | Permanent identifiers with readable title slugs and translation-specific links. |
| D29 | Lyrics, optional musical metadata and transposable chord charts. |
| D30 | All 17 selected musician capabilities (M01–M17); no multiple arrangements initially. |
| D31 | Parallel modular development and one integrated public launch. |
| D32 | GitHub Pages hosting, suitable for a local church. |
| D33 | Church-branded songbook powered by LyricOS. |
| D34 | Publicly accessible without search engine indexing. |
| D35 | Exact Ukrainian/Romanian church names above; church name + localized songbook title; attribution in footer and About. |

## 3. Song library, language and metadata

Each song represents a single work, with one to three independent translated or adapted text versions. Translations can have different titles, stanza structures, composers/arrangements or translators where relevant. Do not fabricate unavailable versions; display only existing language indicators (UA, RU, RO), with accessible language names. Each list row has a title in the preferred lyrics language if available, and otherwise a consistently chosen existing title; R: use interface language next, then Ukrainian, Romanian, Russian, skipping unavailable versions. The interface choice does not change preferred lyrics language. A manually selected translation affects the current song and its shared URL, not the global preference.

| Field | Scope and behavior |
|---|---|
| Title | Required for each published language version; Unicode text. |
| Alternative titles | Optional list per version; indexed. |
| Original title | Optional shared original-language title; indexed. |
| Author / lyricist | Optional shared or version override; multiple contributors allowed. |
| Composer | Optional shared or version override; multiple names allowed. |
| Translator | Optional per version; may identify more than one translator. |
| Year | Optional composition/publication year, with version-specific year if known. |
| Categories | One or more from fixed catalogue; shared across versions. |
| Thematic tags | Flexible, centrally reusable tags; shared across versions. |
| Scripture references | Optional structured biblical references, searchable and browsable. |
| Source | Optional source citation/edition, shared or per version. |
| Copyright / licensing | Optional informational status, holder, licence, attribution, CCLI reference if known and relevant; allow version overrides. |
| Date added | Automatically recorded when song is first published; not reset on edits. |
| Musical metadata | Optional original key, BPM, time signature, style, external recording/sheet-music links; version-specific where appropriate. |
| Lyrics | Ordered, structured verse/chorus/bridge blocks (and optional intro/outro/other blocks), with line breaks preserved. |
| Chords | Optional version-specific ChordPro aligned to lyrics. |
| Internal fields (R) | Immutable ID, stable readable slug and optional aliases, publication state, section IDs, timestamps, schema version. Not public song numbers. |

**Acceptance:** One song with UA and RO but no RU shows one row with UA · RO, opens at preferred available version and offers only real translations. A song with duplicated title remains independently accessible by ID. New metadata appears in the expandable details and search after deployment. A song can be published with lyrics and title but incomplete optional metadata; invalid or duplicate IDs are rejected.

## 4. Fixed categories and flexible themes

The following catalogue is confirmed in English; Ukrainian/Romanian labels are proposed localized equivalents from discovery. Stable keys are technical recommendations. Administrative maintenance of the fixed list is restricted, not ordinary editor-created categories. More than one category per song is allowed; themes may be newly created with normalized duplicate checking and localized labels.

| Group / key | English | Українська | Română |
|---|---|---|---|
| Worship / praise | Praise and Worship | Прославлення та поклоніння | Laudă și închinare |
| Worship / thanksgiving | Thanksgiving | Подяка | Mulțumire |
| Worship / prayer | Prayer | Молитва | Rugăciune |
| Worship / christian-life | Christian Life | Християнське життя | Viața creștină |
| Worship / comfort | Comfort and Encouragement | Потіха та підбадьорення | Mângâiere și încurajare |
| Theology / father | God the Father | Бог Отець | Dumnezeu Tatăl |
| Theology / christ | Jesus Christ | Ісус Христос | Isus Hristos |
| Theology / spirit | Holy Spirit | Святий Дух | Duhul Sfânt |
| Theology / salvation | Salvation | Спасіння | Mântuire |
| Theology / eternity | Second Coming and Eternity | Друге пришестя та вічність | A doua venire și veșnicia |
| Calendar / christmas | Christmas | Різдво | Crăciun |
| Calendar / passion | Passion and Crucifixion | Страждання та розп’яття | Patimile și răstignirea |
| Calendar / resurrection | Easter and Resurrection | Великдень та воскресіння | Paște și înviere |
| Calendar / pentecost | Pentecost | П’ятидесятниця | Rusalii |
| Calendar / harvest | Harvest Thanksgiving | Свято жнив | Sărbătoarea roadelor |
| Ministry / communion | Communion | Вечеря Господня | Cina Domnului |
| Ministry / baptism | Baptism | Водне хрещення | Botez |
| Ministry / fellowship | Church and Fellowship | Церква та спільність | Biserică și părtășie |
| Ministry / mission | Mission and Evangelism | Місія та євангелізація | Misiune și evanghelizare |
| Ministry / children | Children and Youth | Діти та молодь | Copii și tineri |
| Ministry / family | Marriage and Family | Шлюб та сім’я | Căsătorie și familie |
| Ministry / funerals | Funerals | Похорон | Înmormântare |

**Acceptance:** Catalogue contains exactly 22 initial categories, each with two localized labels; an editor can select several, create a thematic tag and use it across songs. Ordinary editing cannot silently create a 23rd fixed category. All category, theme and author directory links open the corresponding filtered library and respect optional language filtering.

## 5. Search — complete inventory

Full-text search works on all translations irrespective of the interface or preferred lyrics language. A language filter constrains results only when selected. Search returns one result per song; show its preferred title, matching version and optional safe highlighted snippet. Cross-language search means finding the linked song through an existing version in another language, not translating arbitrary queries.

| ID | Confirmed capability | Acceptance criterion |
|---|---|---|
| S01 | Song titles | Match any existing language title. |
| S02 | Alternative titles | Match any registered alias. |
| S03 | Full lyrics | A distinctive phrase finds the correct song version, ignoring line breaks. |
| S04 | Authors and composers | Either contributor name returns related songs. |
| S05 | Translators | A translation contributor is searchable. |
| S06 | Categories and tags | Ukrainian/Romanian labels and registered theme aliases find assigned songs. |
| S07 | Scripture references | Common aliases and normalized chapter/verse forms match indexed references. |
| S08 | Original titles | Match original titles even when their language is not a lyrics language. |
| S09 | Typo tolerance | A representative one-character omission or substitution in a sufficiently long word finds the expected song. |
| S10 | Diacritic-insensitive search | sfant finds sfânt; Romanian comma/cedilla variants match; Cyrillic spelling remains meaningful. |
| S11 | Cross-language search | Romanian title/phrase returns the linked song even with Ukrainian preferred. |
| S12 | Search highlighting | Actual matching terms or mapped normalized spans are emphasized safely. |

R: Instant results on typing with keyboard navigation, global search shortcut (Ctrl/Command+K), empty/no-match states, title/exact phrase prioritized above fuzzy matches, clear filters, no external search calls. Exclude drafts and unpublished versions from public artifacts. A direct result link may include the matched language query parameter.

## 6. Information architecture and navigation

| Page | Required content and behavior |
|---|---|
| Home | Library dashboard, prominent search, useful text shortcuts, recently added songs, categories. |
| All Songs | Alphabetical list, preferred titles, language indicators, optional language filter, search/filter/sort. |
| Categories | Fixed category groups and filtered song list. |
| Authors | Browse authors, composers and translators; each contributor opens related songs. |
| Themes | Flexible theological tag directory and results. |
| Scripture | Browse songs by canonical book/chapter/verse references, not a separate Bible-text library. |
| Favourites | Local saved songs; remove and open. |
| Song Collections | Named, ordered local playlists with add/remove/reorder and launch projection. |
| Settings | Independent interface and lyrics preferences, appearance and reader/musician settings, offline controls. |
| About | Exact church identity, purpose, licensing/contact information as supplied, Powered by LyricOS. |

Song detail is reached from any song list or direct URL. Search is accessible everywhere, not a separate mandatory nav item. Projection and Musician are contextual modes and may have dashboard shortcuts. No extra required Recently Added, History or Random Song pages. Admin access is separate and protected; it is not a visitor registration feature.

**Acceptance:** All ten approved destinations work at phone and desktop widths in both interface languages. Home displays real recent published songs and category shortcuts without art. Empty favourites and collections have useful instructions. Back navigation preserves relevant search/list context where practical.

## 7. Reading mode — complete inventory

| ID | Confirmed capability | Acceptance criterion |
|---|---|---|
| R01 | Adjustable font size | Increase/decrease text without clipping; size persists. |
| R02 | Left/center text alignment | Switch alignment without losing lines. |
| R03 | Light/dark mode | System-following and manual light/dark selection work. |
| R04 | Full-screen reading | Hide distracting UI; exit readily via visible control or Escape where supported. |
| R05 | Automatic scrolling | Start, pause, adjust speed; stop at end. |
| R06 | Keep screen awake | Request wake lock after user action; release on exit and handle unsupported/denied state. |
| R07 | Copy lyrics | Copy currently selected version as plain text, including section breaks; respect content authorization. |
| R08 | Share song link | Share/copy permanent URL with selected translation, fallback if native sharing unavailable. |
| R09 | Add to favourites | Toggle and persist by permanent song ID. |
| R10 | Add to collection | Choose or create a local playlist and add current song. |
| R11 | Collapsible song information | Expand approved metadata including Scripture, source and copyright. |
| R12 | Previous/next song | Move in current list/playlist order with correct endpoints. |
| R13 | Print-friendly lyrics | Print selected text without app navigation, readable pagination and attribution as relevant. |
| R14 | Side-by-side translations | Choose any two available versions; parallel columns on wide screens, alternating sections on narrow screens; manual override. |
| R15 | Projection mode | Launch the separate operator and projector workflow described below. |
| R16 | Remember reading preferences | Retain font, alignment, appearance and relevant reading defaults locally after reload. |

**Bilingual details (R):** Default single language. Pair sections by explicit correspondence key if available, otherwise sensible section type/ordinal matching. Show unmatched sections with an honest missing counterpart; never align unrelated text solely by its array position. The mobile alternating layout follows matched section order, with localized language labels. Provide wide-column/stacked override even when automatic layout differs; allow horizontal scrolling only if an intentionally forced layout cannot fit. Long lyrics stay readable; no auto-generated translations.

## 8. Favourites and song collections

**C:** No visitor accounts, central synchronization, portable collections or structured service-planning module. A simple collection is a named ordered playlist of songs, supporting repeat entries, reordering, removal, selection of lyrics language and musical key per entry, custom verse sequence and launch presentation. Favourites are independent of playlist membership; each song stores a local preferred key. Local storage may use browser LocalStorage and IndexedDB (both are device-local); clearing site data, private browsing, browser eviction or changing devices can lose data. Do not imply cloud backup.

**R:** Store entries with unique entry IDs and song IDs; preserve repeat songs; if a song is unpublished, mark unavailable, allow removal and do not silently substitute another song. Use touch-friendly move buttons in addition to drag-and-drop. Do not overwrite global language/key preferences when setting an individual playlist entry.

**Acceptance:** Create, rename, reorder, delete playlists, add same song twice with distinct language/key choices, reload offline, open collection and advance through exact playlist order. Clearing the browser data results in documented loss, not remote recovery.

## 9. Presentation mode — complete inventory

A dedicated local worship system has an operator window and an output window opened on a second display. The congregation sees lyrics only (unless title/section labels/copyright are enabled). No imagery, chords, buttons, thumbnails or web navigation on output. Black background/white text default; adaptable 16:9 layout. Operator sees current playlist, section list, live output and next slide; selection may cue or go live explicitly, with a reliable indicator of actual output state.

| ID | Confirmed capability | Acceptance criterion |
|---|---|---|
| P01 | Separate projector window | Open dedicated output, move to second monitor, enter full-screen via user action; operator remains separate. |
| P02 | Live and next-slide previews | Live preview reflects acknowledged output; next reflects the next sequence item. |
| P03 | Keyboard shortcuts | Previous/next, blank/restore, go live and exit are documented and tested without interfering with text inputs. |
| P04 | Blank-screen control | Toggle blank output instantly; restoring displays current selected slide. |
| P05 | Custom song order | Play complete ordered collection; operator can reorder before launch. |
| P06 | Custom verse/chorus order | Repeat/skip/reorder sections via section IDs, e.g. V1–C–V2–C–B–C. |
| P07 | Instant song search | Search offline or online; cue a found song without changing output until intended. |
| P08 | Single-language projection | Present any available translation. |
| P09 | Bilingual projection | Present an explicitly chosen pair; match sections where possible; handle unequal line/section counts. |
| P10 | Adjustable lines per slide | Set maximum chunk length; preserve lyric line breaks; split long stanzas appropriately. |
| P11 | Automatic text fitting | Measure actual available area; wrap/fit or split rather than clip; maintain a legible minimum. |
| P12 | Custom text appearance | Adjust size, weight, alignment, foreground/background colours; reset default. |
| P13 | Optional song title | Toggle title slide or display title within output as configured. |
| P14 | Optional section labels | Show/hide localized verse, chorus or bridge label. |
| P15 | Copyright footer | Show supplied attribution when required/configured; no fake copyright claims. |
| P16 | Offline presentation | With downloaded library/app, start and run entire collection offline including projector window. |

**R:** Use an explicit session/channel identifier, sequenced messages, initial-state handshake, acknowledgement and full-state resync after a projector reconnect. Output opens blank by default; distinguish disconnected, ready, live and blank status. Prevent multiple operators from accidentally controlling one output. Browser popup/fullscreen restrictions require user gestures and a manual move-to-projector fallback; do not promise automatic display placement on every browser. Preserve the library release during a service; apply updates after the operator exits. Trilingual projection, remote control from a separate device and export to PowerPoint/PDF are excluded from initial release. Printing individual lyrics/charts remains included.

## 10. Musician mode — complete inventory

Musician view is optional for songs with supplied chord charts. It uses text-first chord/lyric alignment and transposition; projection always renders plain lyrics only. Musical key, tempo/time signature, diagrams and external links are optional per language. No audio playback, generated musical arrangements or multiple arrangements for a single translation in launch scope.

| ID | Confirmed capability | Acceptance criterion |
|---|---|---|
| M01 | ChordPro support | Parse chord tokens anchored to lyric words; no raw brackets in clean reader. |
| M02 | Automatic transposition | Transpose through 12 pitch classes, preserving chord qualities and slash bass notes. |
| M03 | Original musical key | Display recorded key and reset transposition to it. |
| M04 | Remember selected key | Save song preferred key locally and restore on reopening. |
| M05 | Musical key per playlist entry | Different entries of one song retain different keys without changing other entries. |
| M06 | International notation | Display C D E F G A B with accidentals. |
| M07 | Solfège notation | Display Do Re Mi Fa Sol La Si with accidentals, including bass notes. |
| M08 | Sharp/flat preferences | Render enharmonic alternatives according to preference/key without changing pitch. |
| M09 | Capo calculator | Show sounding key and guitar shapes adjusted for capo; test G sounding with capo 2 → F shapes. |
| M10 | Guitar chord diagrams | Display accurate, labelled fingering for supported chord shapes; identify unavailable shapes rather than guessing. |
| M11 | Piano chord diagrams | Display correct chord pitch classes/keyboard positions for supported chord types; show slash bass where appropriate. |
| M12 | Tempo and time signature | Optional BPM and metre display/edit; preserve absent values. |
| M13 | Visual metronome | Silent adjustable beat indicator with start/stop, no audio; configurable tempo and beat accent. |
| M14 | Automatic scrolling | Start/pause/adjust same reading scroll engine with chords visible. |
| M15 | Print chord charts | Print aligned chords and chosen key/notation; no UI clutter. |
| M16 | Translation-specific charts | Switching translations selects its own chart/metadata; lyrics-only fallback if absent. |
| M17 | External recording links | Show validated https links, indicate external/online destination; do not fetch/embed recordings by default. |

**R:** Chord parsing supports roots, enharmonics, minor/major, diminished/augmented, seventh, extensions, suspensions, additions and slash bass; unknown tokens produce editor validation warnings and do not corrupt lyrics. Separate canonical pitch representation from display spelling. Capo adjusts shape pitch down by fret count while concert key stays fixed; choose supported capo range such as 0–12. Diagrams are functional exceptions to the no-imagery rule; use verified library or independently generated standard chord shapes reviewed by a musician, no proprietary sheet music. Test wrapping so chords stay visually anchored to words at different sizes. ChordPro is never reconstructed from an external protected recording.

## 11. Administration and publishing

**C:** Hybrid administration, two roles, direct publishing for either role. Structured visual editor is default/only required visual editing mode, with preview, draft saving, duplicate detection and Git history. Direct repository editing remains for trusted technical maintainers. R: to preserve restrictions, only administrators receive unrestricted repository write access; editors publish through a role-enforcing service.

| Operation | Administrator | Editor |
|---|---|---|
| Add/edit songs, lyrics, translations, metadata and chords | Yes | Yes |
| Assign fixed categories; create tags | Yes | Yes |
| Save draft, preview, publish | Yes | Yes |
| Unpublish song; permanently delete | Yes, confirmation | No |
| Fixed category maintenance | Yes, exceptional config change | No |
| Restore earlier revisions | Yes | No |
| Manage users, roles and website settings | Yes | No |
| Direct GitHub repository write access (R) | Trusted maintainers only | No unrestricted write |

No compulsory review/approval gate for editors. Automated schema and integrity checks apply equally to both roles. An editor can publish a valid song without an administrator. Optional copyright data does not block publication automatically; editors still must ensure rights. Admin/editor access is online only. No credentials in public code or offline browser cache.

### Visual editing workflow

1. Sign in via GitHub; verify role on every privileged action.
2. Search existing songs by multilingual titles/aliases; create a new immutable ID only when needed; surface possible duplicates, allow legitimate distinct titles.
3. Fill shared metadata; add or select UA/RU/RO versions. Only one version required.
4. For each version, edit structured section blocks with type, numbering/label, lines, optional alignment key; reorder, duplicate, insert, remove. Assign optional ChordPro and musical fields with preview; preserve exact entered lyrics.
5. Paste full text into intelligent import. Detect common UA/RU/RO and English headings (e.g. Куплет, Приспів, Припев, Strofa, Refren, Verse, Chorus, Bridge), numbering and blank-line stanza boundaries. Preserve accents, punctuation and line order. Mark uncertain sections; user confirms or corrects before saving. No automatic translation, no bulk file import requirement, no paid AI.
6. Preview both reader and chord views, relevant bilingual alignment and projection sequence; validate. Save draft privately/local to authorized workspace or a non-deployed private source, then publish.
7. Publish commits a valid file; show pending, validation, deployed or failed state distinctly. Confirm successful deployment before claiming public update. Git history enables recovery and audit. Handle concurrent edits via expected revision; show conflict, never overwrite silently.

**Acceptance:** Unauthorized visitor cannot create/edit/publish; authenticated editor publishes valid song without approval but cannot delete/unpublish or manage permissions, even by manipulating UI/API input. Admin can restore revision. Imported text with ambiguous headings can be corrected visually; failed validation or concurrent edit does not corrupt existing publication. Direct admin commit triggers same build checks and site update.

## 12. Offline and public accessibility

**C:** Installable PWA with complete offline songbook, search, browsing, favourites, collections, chord tools and presentation. Public no visitor login; request non-indexing. Informational copyright only.

**R:** Provide initial “Download offline library”/installation flow, progress, size estimate, last updated and ready indicator. Cache site shell, routes, font resources if any, search data, all authorized public songs/versions, chord data, presentation assets; use versioned content snapshots and integrity verification. Return reliable offline route fallback by permanent ID, including never-opened songs once full download succeeds. Atomic update keeps previous complete snapshot if download interrupted; periodically check when online; let users retry and remove offline download. Do not cache admin routes, tokens, drafts, external media or secret config. Browser installation, storage persistence and screen wake-lock vary; explain platform-specific fallbacks. Browser storage can be evicted, so offline readiness must be checked before a service.

Noindex meta tag on all public pages including song details, alternate URLs, app shell and output routes. Avoid submitting a sitemap; do not block crawlers from fetching noindex directives via blanket robots disallow. Noindex is a request, not a privacy measure; anyone with public URL may access and download. Public repository source may also be discoverable independently; choose repository visibility with church approval, and check plan eligibility if private source is needed.

**Acceptance:** After full verified download, disconnect networking and reload/open never-viewed song, search a lyric in another language, transpose, open saved collection and separate projector, and present it. Interrupted update retains usable older snapshot. Reconnection detects new version; update applies safely. Published HTML includes noindex and no visitor login requirement. Unpublished material and admin secrets absent from all public artifacts.

# Part II — Technical architecture

## 13. Proposed architecture and stack

**C:** GitHub files are authoritative for published content, GitHub Pages hosts public site, builds automatically after publication, no visitor account or database. Web and offline app should use the same code and data. All modules released together.

| Layer | Recommended implementation (R) |
|---|---|
| Static public site | Astro + TypeScript; static output, generated song routes. |
| Interactive modules | React islands/components for search, player-free reader, playlists, musician and projection controllers. |
| Styling | Tailwind CSS or a compact token-based CSS layer; standard system fonts; Lucide functional icons. |
| Content | UTF-8 Markdown files with validated structured front matter; version-specific lyric/ChordPro sections; plain JSON generated at build. |
| Validation | Shared TypeScript schema (e.g., Zod) and deterministic parser with tests. |
| Search | Build-time multilingual index (e.g., MiniSearch or FlexSearch after fixture validation); exact phrase and reference matching plus fuzzy index. |
| Local preferences | LocalStorage for small settings/favourite IDs; IndexedDB for collections, offline content and snapshots. |
| PWA | Service worker, manifest, Cache Storage and IndexedDB; version manifests. |
| Projection | Same-origin BroadcastChannel with session-specific messages, acknowledgement and reconnection. |
| Musician | Pure deterministic ChordPro parser/transposer, chord-shape data and visual beat timer; no paid APIs. |
| Admin | Structured editor, role-enforcing HTTPS publishing service with GitHub App; details Section 16. |
| CI/CD | GitHub Actions validates and builds from main; deploys static artifact with Pages. |
| Testing | Vitest, Playwright, schema fixtures and manual multi-display/real-device testing. |

This stack is a recommendation, not a locked dependency/version decision. Select stable compatible versions at implementation, pin lockfile, and minimize dependencies. Alternatives must preserve requirements and offline behavior. No proprietary song storage format. Public hosting remains GitHub Pages; a small separately hosted or locally managed administrative service is necessary for secure web publishing unless requirements change.

**Data flow:** authorized editor → private publishing service → validated Git commit → GitHub Actions → generated static routes, search index and offline bundle → GitHub Pages → browser/PWA. Trusted administrator can edit repository directly → same validation/build. Public browsers never write to GitHub. Projection/musician/preferences operate locally.

## 14. Repository layout and content contract

Proposed repository tree (one church-owned repository for simple operation; private/public source decision open):

```text
lyricos/
  .github/workflows/{validate,deploy}.yml
  content/
    songs/<immutable-id>.md
    taxonomy/categories.json
    taxonomy/tags.json
    church.json
  src/
    domain/                 schema, parser, identity, section mapping
    i18n/{uk,ro}.json
    components/             shared accessible UI
    modules/{songbook,search,reader,collections,musician,presentation}/
    pages/                  generated static routes
    offline/                snapshot builder and service worker
  admin/                    structured editor and publishing-service source
  public/                   manifest, functional app icons, robots.txt
  tests/{unit,fixtures,e2e}/
  docs/                     maintenance, rights and deployment runbooks
  package.json
  astro.config.mjs
  README.md
```

The repository includes source and public songs; private drafts/secrets are never committed to a public repo, including Git history. Admin service deploys separately and is excluded from Pages build except optional login link. Validate schema identifiers, safe Markdown and URLs, category/tag IDs, unique IDs, language codes, required title/sections and order references. Define a canonical Markdown front matter that supports translation-specific section arrays, or use human-readable Markdown section bodies with metadata; one canonical representation only. Example below is schema illustration with deliberately non-song placeholder text, not an importable rights-cleared song.

```yaml
schemaVersion: 1
id: "s_7k4m5p2q"
slug: "example-song"
status: published
originalTitle: "Example title"
authors: []
composers: []
year: null
categories: [praise]
tags: []
scripture: []
source: null
copyright: null
dateAdded: "2026-12-25"
translations:
  uk:
    title: "Приклад назви"
    alternativeTitles: []
    translators: []
    sections:
      - id: "uk-v1"
        type: verse
        number: 1
        pairKey: "v1"
        lines: ["[Example line entered by editor]"]
      - id: "uk-c"
        type: chorus
        pairKey: "chorus"
        lines: ["[Example chorus entered by editor]"]
    defaultOrder: ["uk-v1", "uk-c", "uk-v1", "uk-c"]
    music:
      originalKey: null
      bpm: null
      timeSignature: null
      chordPro: null
      externalLinks: []
  ro:
    title: "Exemplu de titlu"
    sections:
      - id: "ro-v1"
        type: verse
        number: 1
        pairKey: "v1"
        lines: ["[Example translation entered by editor]"]
    defaultOrder: ["ro-v1"]
```

Use durable random ID generation (e.g., UUID/ULID) with uniqueness check; sample ID only illustrates format. One source file per song, version arrays not separate identity. Optional shared metadata may be overridden by version. Store actual lyrics as structured line arrays in YAML front matter or structured body; use a reversible deterministic serializer. ChordPro text optional, aligned to section IDs; validate lyric consistency and retain canonical plain lyrics for display. Copyright metadata remains optional; support public domain, authorization, open licences, unknown, holder, translation source, CCLI number and free-text attribution without forced status gate. No copying protected works from external sources; initial test content uses original placeholders, clearly authorized material or verified public-domain texts/editions.

**URL contract:** recommended canonical route `/songs/<id>/<stable-slug>/` and translation link `?lang=uk|ru|ro`. Keep a stable original readable slug even after title edit, or retain build-generated old aliases/redirect pages; provide generated ID-only fallback route. Resolve by ID; static Pages cannot automatically handle arbitrary new/old slugs using server rewrite rules. Support Pages project base path in all hrefs/assets/scope. No visible numbering. Internal references use IDs only.

**Scripture indexing:** canonical book key, chapter, verse start/end, optional display notation with UA/RO aliases and RU search aliases; handle verse range overlaps and common alternate book names. Do not host unrelated Bible texts; relative references remain metadata.

## 15. Search, offline and projection engineering

### Search

Build index only from published records, flatten per-language searchable fields with ID and version, store normalized and original spans. Normalize NFC, locale-aware case, apostrophe/hyphen/whitespace, Romanian cedilla/comma spellings; fold Romanian diacritics and maintain both strict and folded forms for Ukrainian/Russian to avoid conflating meaningful letters. Tokenization must handle Cyrillic/Latin; rank exact prefix/title and phrase higher than contributor or fuzzy matches; avoid overly broad fuzz for short strings. Dedupe by song ID while retaining match language. Validate references separately and highlight escaped original text, never HTML insertion. Client indexes loaded locally; no analytics or external query transmissions.

### Offline and installation

Manifest with localized church-branded names, functional text-derived app icons, correct base scope/start URL, display standalone. Service worker caches immutable hashed assets and reference routes; use release manifest with content version/hash and size. Download entire public dataset and route shells; verify completeness before marking ready. Keep current and prior complete version; avoid mixing old indexes/new lyrics. Cache network failures safely, maintain stale-content notification. IndexedDB migrations versioned with rollback/copy; avoid quota failure wiping favourites. Keep wake lock optional, not a guarantee. A previously downloaded public song may remain in a user's cache after takedown until connection/refresh; design update to remove unpublished versions and explain this limit to church leadership.

### Presentation

Operator uses local collection IDs and resolved section IDs; generate ordered slide objects with language lines, optional title/labels/footer and settings; preview and projector share rendering function and same content release. BroadcastChannel only on same-origin; no network or cross-device remote control. Proposed message types: HELLO, STATE, ACK, READY, HEARTBEAT, CLOSE. Include sequence and session IDs, ignore stale or unrelated messages, resync state as needed. Separate window opens by user action; output starts blank, acknowledges readiness; do not confuse operator preview with acknowledged live state. Handle popup blocking with explicit instruction/launch link. Browser fullscreen is user-driven; window can be dragged to display. Test on church computer and actual projector, not only simulated layouts.

### Musician

ChordPro syntax parsed into lyric/chord anchors and section mappings; test Unicode and long line wrapping. Core pitch transposition operates on roots/basses, preserving suffixes; support semitone roundtrip and enharmonic spelling. Use controlled chord diagram lookup or correct algorithm; label tuning/fingering, missing diagrams gracefully. Visual metronome based on monotonic timing, pause/recover on background tab; display only, not sound. External links obey https allowlist validation and open safely.

## 16. Secure administration: documented resolution

### Constraint and trade-off

GitHub Pages serves static files and cannot execute server-side authentication or enforce role permissions. An editor-facing dashboard with client-side checks alone cannot securely protect a GitHub write token. GitHub browser authorization code exchange for a GitHub App involves a client secret; installation tokens require a private key. Both must remain outside downloadable public code. Source: official GitHub documentation in References 1, 3–5.

**Recommended resolution (R; deployment approval still open):** host a minimal, same-origin admin UI + HTTPS publishing service separately from the static public site. This can be a modest managed function service or small church-admin-operated service with secure secret storage. Use a GitHub App installed only on the church content repository. No visitor backend or database; admin service has minimal role configuration and short-lived session state only. Public site stays on GitHub Pages. Cost, provider, endpoint and GitHub organization ownership are not yet selected. A public Pages-only web dashboard cannot satisfy the agreed roles securely without this or an equivalent authorization mechanism.

### Auth and authorization design

- Register GitHub App with minimum permissions (repository metadata read, contents read/write; no unrelated repositories, workflow or organization admin permissions unless clearly justified). Use GitHub web OAuth for identity: validate callback, state, PKCE, redirect and verified immutable GitHub user ID. Use a church-controlled role allowlist held privately by service, admin-managed through authorized endpoint. Review role revocation immediately on each privileged request; keep no visitor accounts.
- Server exchanges authorization code; keep client secret, private key and app/user tokens in server secret store. Obtain short-lived installation access token scoped to church repository and minimum permissions. No secrets in JavaScript bundles, source control, LocalStorage, logs, service worker, URLs or public artifacts. Clear sensitive data on sign-out. Use HTTPS, secure HttpOnly SameSite session cookies, CSRF checks, strict origin policy, expiry and reauthentication for high-impact actions; do not trust browser-supplied role.
- API exposes fixed song operations only, not arbitrary GitHub API/path/branch execution. Server validates payload with shared schema, checks that target paths are under content/songs, expected SHA and current publication state. Editors may create or update drafts and directly publish valid songs; forbid deletion, unpublishing, category catalogue/settings/role changes. Restrict direct write access to trusted administrators; unrestricted editor Git permissions could bypass application-level policy. Never grant editor arbitrary repository write token.
- Admin can manage roles, restore, unpublish/delete with explicit confirmation. Record actor ID, operation, song ID, commit SHA, time and status; avoid storing secret tokens or unnecessary personal data. Handle concurrent edits via revision check. Implement size limits, escaped preview output, rate limits, sanitized URL handling and failure responses. Prevent path traversal and front-matter injection. Session/role tests must run before launch.
- GitHub App commit triggers standard push-based deployment; avoid commits made with workflow GITHUB_TOKEN for this flow because those do not trigger ordinary Pages builds. Confirm publish status by observing build/deploy result. On validation failure keep prior public release, report actionable error and recovery path.

### Source visibility, deployment and alternative

Public repository can use standard Pages free plan subject to GitHub terms; private source with Pages may require eligible paid plan. Confirm repository ownership/visibility and plan before setup. Avoid public draft history; private service/local drafts are sufficient. Use branch protections/checks as available; grant only intentional publishing paths, keep administrator emergency direct path documented.

If absolutely no additional service is desired, a local trusted administrator-only visual authoring tool could produce validated files and commit using existing local GitHub credentials. That would be simpler for the church but would not meet server-enforced Editor vs Administrator permissions for direct public dashboard publishing without an additional trusted workflow. It is a fallback proposal requiring explicit scope approval, not chosen implementation. Do not use shared PATs, long-lived tokens pasted into a public dashboard, or simulate real authentication with client flags.

**Security release acceptance:** End-to-end test with real authorized editor and admin, unauthorized denial, revoked editor denial, guessed URL/token absent, CSRF and XSS checks, path traversal rejection, forbidden unpublish/delete rejection even via API, valid publish triggers actual build, failed validation leaves last good deploy, logs contain no key/token, source bundle scan clean. Admin session and output tested independently; role restrictions remain effective if UI controls are bypassed.

## 17. Build, deployment and recovery

GitHub Actions on pull request and push to main: checkout → locked dependency installation → schema validation and rights warnings (not rights classification gate) → tests → generate pages/index/manifest → artifact checks (no drafts, secrets, external protected content) → deploy Pages only for validated main. Use limited workflow permissions for compile and dedicated Pages deployment permissions; pin approved actions; avoid running untrusted content as code. Record release hash; publish atomically. Set base URL/scope for repository path or custom domain. Use a stable church-owned account/repository and at least two responsible maintainers where feasible, protected credentials and MFA.

Updates: editor publish/direct admin commit triggers new build automatically, with clear status. Failed build retains last successful deploy; resolve error or revert commit, rerun deployment. Back up repository to church-controlled location and periodically test restoration. Public PWA may lag until updates applied; display version and update availability. Keep deployment artifacts free of credentials. No assumed cost: default Pages subdomain can avoid domain purchase; verify plan, service hosting costs and usage before commitment. Custom domain optional/open.

# Part III — UI/UX design specification

## 18. Brand and localization

**Confirmed:** Exact full names: ХВЄ (Солотвино, Великий Бичків) and Creștini de Credință Evanghelică (Slatina, Bocicoiu Mare, Strâmtura). Primary application label: church name + localized songbook title. Footer and About: “Powered by LyricOS”. R: full homepage heading “ХВЄ — Християнський пісенник” with locality line; “Creștini de Credință Evanghelică — Cântări creștine” with locality line; compact labels “Пісенник ХВЄ” and “Cântări CCE” if church confirms. Full names remain unchanged in About and brand settings. Proposed default UI Ukrainian, default lyrics Ukrainian; independent selectors and remembered choice, manual language switching. Browser-language detection was not selected as a requirement.

Translate all navigation, form labels, errors, empty/loading/offline states, administrative interface, settings, dates, accessibility labels, section terminology and shortcuts into UA/RO (R). Show Russian lyrics and language names/titles as content, not Russian UI. Render lyric section labels in selected lyric version's language; bilingual projection uses each version label if enabled. Use locale collation for preferred displayed titles (UA or RO/RU as appropriate), preserving original accents. Verify Romanian church terminology/local translations with a bilingual reviewer.

| Navigation | Українська (proposed) | Română (proposed) |
|---|---|---|
| Home | Головна | Acasă |
| All Songs | Усі пісні | Toate cântările |
| Categories | Категорії | Categorii |
| Authors | Автори | Autori |
| Themes | Теми | Teme |
| Scripture | Біблійні тексти | Referințe biblice |
| Favourites | Обране | Favorite |
| Song Collections | Добірки | Colecții |
| Settings | Налаштування | Setări |
| About | Про збірник | Despre |
| Projection | Проєкція | Proiecție |
| Musician | Для музикантів | Pentru muzicieni |

## 19. Visual system

Classic macOS-inspired, not a pixel-identical replica of a proprietary interface: neutral grey surfaces, white/dark reading canvas, blue functional accent, rounded controls, subtle separators and shadows, native-feeling keyboard focus. No fake traffic lights, decoration, photographs, song art, album thumbnails or gradients; only functional icons and musician diagrams. Use system stack -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif, with full Cyrillic/Latin coverage. Do not distribute proprietary system font files. Restrained motion respecting reduced-motion settings.

| Token | Light (R) | Dark (R) |
|---|---|---|
| Canvas | #FFFFFF | #1C1C1E |
| Sidebar | #F3F3F5 | #29292C |
| Elevated surface | #F8F8FA | #252527 |
| Primary text | #202124 | #F5F5F7 |
| Secondary text | #62646A | #B5B5BD |
| Divider | #DEDFE3 | #3A3A40 |
| Accent | #0066CC | #409CFF |
| Projection default | Black / white | Black / white |

R: base 16 px UI, reader initial 20 px with user-adjustable range (e.g., 14–40 px), line-height ~1.5, 44 px target area, spacing multiples of 4 or 8, 8–12 px control radius. Test normal text contrast at least 4.5:1, large text 3:1, clear focus and visible error indicators; not relying on colour alone. Confirm touch, screen readers, keyboard, zoom and reduced motion. Lyrics line breaks preserved by semantic text elements, not images. Print styles remove navigation/control elements and prioritize black text, page breaks and legally relevant attribution.

## 20. Screen layouts and interaction

| Screen | Desktop / tablet | Mobile |
|---|---|---|
| Shell | Compact sidebar with 10 destinations, top search and language/settings | Top brand/search, bottom bar for Home, Songs, Search, Favourites; More menu for others (R). |
| Home | Church brand, search, category shortcuts, recent additions, optional mode shortcuts | Same order in single-column compact dashboard. |
| All Songs | List/table-like rows, title + available languages, sort/filter controls, favourite action | Full-width rows, readable title/indicators, compact filter sheet. |
| Directories | Text lists and grouped category sections, filters and counts if useful | Single-column text, no artwork. |
| Song detail | Title, language tabs, controls, lyric blocks, expandable metadata; adaptive dual view | Large lyrics, scrollable language choices, compact toolbar, alternating bilingual stanzas by default. |
| Favourites | Text list with saved state | Same, accessible remove/toggle. |
| Collections | List of collections, selected ordered entries and mode launch | Drill-down list and reorder buttons. |
| Settings | Grouped language, theme, reader/musician, offline download sections | Stacked settings with persistent values. |
| Admin | Protected list + structured editing panel, language tabs, validation/preview/publish states | Responsive editor; mobile usability but complex editing optimized for desktop. |
| Musician | Chords toggle, key controls, capo, notation, tempo, diagrams; anchored chord lines | Compact collapsible controls, wrapping preserving chord anchors. |
| Operator | Collection/section pane, live/next previews, clear connected/blank status and controls | Responsive operator fallback; desktop recommended for dual-display. |
| Projector | Full-screen, text-only, 16:9 adaptable with safe margins | Only if opened locally; not a remote controller. |

Navigation context stays identifiable, filters are clearable, keyboard focus retained after modal close, error messages specify next action. Song list displays one row per work; no song numbers. Distinguish lyric language tabs from UI language setting. Projection/reader/chord actions are separate: switching to projection never displays chords. All interactive controls have meaningful labels and state, no decorative badges.

# Part IV — Development and deployment roadmap

## 21. Parallel modular delivery with one launch

No independent public phases: build parallel modules against shared content contracts, integrate in beta, then release entire product together. No dates, staffing or budget assumed. If one developer implements streams sequentially, modular boundaries and one public launch still apply.

| Workstream | Deliverables | Dependencies / exit gate |
|---|---|---|
| Foundation | Repo, schema, stable IDs, church branding, localization, tokens, fixtures, testing contracts | Agree content/section model and routes; schema fixtures pass. |
| A — Songbook | Home, all destinations, search S01–S12, reader R01–R16, favourites/collections, PWA | Foundation; reader and search offline verified. |
| B — Presentation | Operator + projector, all P01–P16, sequence/chunk renderer, collection launch | Shared section and playlist APIs; real dual-display tests. |
| C — Musician | M01–M17, ChordPro, chord shapes, print, silent metronome | Shared language/section/playlist data; reviewed chord tests. |
| D — Administration | Visual editor, import, metadata, roles, Git publishing, preview, deploy status | Secure service decision, real test repo, authorization tests. |
| Integration | Shared preferences, route links, search-to-reader-to-presentation, offline snapshot, localized UX | All streams functional; end-to-end tests and church beta. |
| Release | Final content rights review, device checks, backup/runbook, deployment/account settings | All launch acceptance gates passed; church signs off. |

### Dependency milestones

1. Freeze schema and shared contracts; choose hosting/service for administration and confirm source-repo privacy; obtain representative authorized content.
2. Implement common static shell, local data and search index fixtures; supply stable integration interfaces.
3. Develop A/B/C/D independently against test fixtures; avoid incompatible changes by versioning schema and shared types.
4. Integrate playlists, translations, musician preferences, reading and presentation. Use local preview or non-public test environment, not public launch.
5. Run integrated beta on actual church laptop, projector, phones and tablet; obtain content/localization review, accessibility and security verification.
6. Finalize account setup and publishing pipeline; deploy once all modules pass. Train admins/editors and worship operators. Maintain runbooks and backups.

## 22. Testing and release gate

These are recommendations for measurable acceptance in addition to the feature-level tests in Parts I–III. Maintain a traceability matrix with test ID, status, date, version and reviewer. No test has been run at specification time.

| Test | Scenario and pass condition |
|---|---|
| T01 Content | Validate UA/RU/RO fixtures including missing translation, unusual diacritics, duplicate titles, long sections, reordered chorus, optional metadata, invalid IDs. |
| T02 Search | All S01–S12, exact and fuzzy cases, normalized Scripture, mixed scripts, one result/work, wrong-language filter and empty result. |
| T03 UI | All 10 destinations, both interface languages, 320/390/768/1280 px widths and 200% zoom; no unintended overflow or clipping. |
| T04 Reading | R01–R16, print preview, full-screen exit, wake-lock denial and unsupported native share fallback. |
| T05 Bilingual | Unequal verse counts and lengths; manual override; no missing translation fabricated; copy selected language. |
| T06 Local storage | Favourites, playlist repeats, song/entry key differences, reload; unavailable song after update; no cross-device sync claims. |
| T07 Projection | P01–P16 with second monitor, blank/restore, rapid keyboard navigation, disconnected/reconnect, popup/fullscreen fallback, long bilingual slides. |
| T08 Chords | M01–M17, all keys, slash/inverted chords, notation, capo, original reset, chord-wrap, supported/unsupported diagrams, silent metronome. |
| T09 Offline | Entire downloaded library, never-opened song direct route, search, chord and projector offline; interrupted snapshot and update/recovery. |
| T10 Access control | Anonymous/Editor/Admin tests, forbidden actions via crafted requests, revoked role, stale revision, secret/public-cache scans. |
| T11 Import | Pasted UA/RU/RO labelled and unlabelled text; ambiguity correction; no lost/duplicated lyric lines; no duplicate ID. |
| T12 Deployment | Direct admin commit and editor publish each validate/deploy automatically; bad content leaves previous release; revert tested. |
| T13 Indexing | Every output HTML route requests noindex; no public sitemap submission; no claim of privacy; no drafts indexed/cached. |
| T14 Browser/device | Current church desktop browser, mobile Safari/Chrome and common desktop browsers; install affordances, service worker, keyboard and actual projector. |
| T15 Accessibility | Keyboard-only navigation, screen reader headings/labels, visible focus, contrast and reduced motion, readable lyric and chord printout. |
| T16 Rights and content | Church verifies publication/offline/print/projection/chord rights for each included version; optional metadata policy unchanged; remove unauthorized material. |

Suggested performance targets (R): test representative library of at least 1,000 multilingual records on the church's actual hardware if anticipated size supports this; typical local search result in under 200 ms after index ready; first reader interaction without noticeable delay; projector output update typically within 200 ms locally; offline downloads show measured bytes/progress. Targets are QA goals, not guaranteed benchmarks. Use no external assets essential to offline operation. Document browser-specific unsupported features and fallbacks rather than claiming universal support.

## 23. Operation and maintenance

- Assign church owner, at least one backup repository maintainer where possible, editors and worship operator. Use individual GitHub accounts with MFA; no shared password. Document role grants/revocation and service secret rotation.
- Editors enter songs and translations, verify duplicate/source/rights, preview, directly publish. Admin handles deletion, restoration, fixed category maintenance, branding and permissions. Check build status before announcing new songs.
- Before worship: update/download full library, verify offline status, prepare playlist/keys/sections, connect display, test bilingual slide and blank control, disable updates mid-service. If projector disconnects, reopen output and resync; use reader as fallback. Offline admin editing/publishing not required.
- After worship: exit fullscreen, release wake lock, allow update. Browser data loss is possible; no portable collection feature or cloud backup selected. Church can restore published source via Git history and repo backup, not visitors' local playlists.
- Periodically update dependencies, review GitHub/security advisories, verify credentials, test deployment and restore, review rights/contact information and remove content when needed. New features require scope decision, not automatic additions.

## 24. Open configuration decisions and risk register

| Item | Status / mitigation |
|---|---|
| Admin service | Recommended secure approach documented in Section 16; choose service/provider/owner and authorize setup; launch blocked until real permission tests pass. |
| Repo owner/name/visibility | Not supplied. Public source may expose content/indexability independently; verify GitHub plan and church policy. |
| Domain | Not selected; GitHub Pages subdomain sufficient unless custom domain approved. |
| Roles | Names/GitHub IDs of administrators and editors not supplied; configure private allowlist. |
| Initial library | No files, songbook editions, rights clearances, actual chords or metadata supplied; obtain authorized material. |
| UI wording | Exact church names confirmed; proposed compact labels, localized strings and category wording require bilingual review. |
| Defaults | Ukrainian initial UI/lyrics, fallback order, sizes, notation and colours recommended; independent preferences confirmed, exact defaults not separately approved. |
| Browser constraints | Offline storage can be evicted; wake lock/fullscreen/PWA install vary, output popup needs user gesture; verify church devices, document fallbacks. |
| Noindex | Not access control; repository and retained offline copies may remain discoverable; ensure permissions include public access. |
| Costs | No price or plan guarantee; verify GitHub plan and admin service costs; no subscriptions for visitors or necessary paid AI. |
| Scope control | No bulk imports, multilingual UI beyond UA/RO, visitor accounts/sync, portable collections/export, trilingual projection, remote control, presentation export, multiple arrangements, structured service plans, commercial features or decorative art. |
| Release | All approved modules required for one public launch; no implementation/deployment yet. |

## 25. Launch checklist

- [ ] Confirm church account, repository visibility/plan, domain decision and admin service.
- [ ] Verify exact branding, translations, content sources and rights.
- [ ] Implement shared schema and all D01–D35 requirements; track S01–S12, R01–R16, P01–P16 and M01–M17.
- [ ] Verify 22 categories, 10 navigation destinations, two interface languages and three song languages.
- [ ] Complete local-only accounts/preferences, offline install/download, GitHub publish pipeline, secure role enforcement and backup/recovery.
- [ ] Integrated beta: confirm every T01–T16 pass or document and resolve release-blocking defects.
- [ ] Obtain church approval before public deployment; teach editor and projection workflows.
- [ ] Launch one integrated release on GitHub Pages; confirm noindex, real deployment and offline readiness.

# References — official documentation and implementation starting points

The following GitHub documentation was consulted on 25 December 2026 to ground the recommended admin and deployment design. Other implementation libraries are proposals requiring version/compatibility checks when development begins.

1. GitHub Docs, Creating a GitHub Pages site — static hosting and server-side limitation. https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
2. GitHub Docs, Using custom workflows with GitHub Pages — Actions-based builds and publishing. https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages
3. GitHub Docs, Generating a user access token for a GitHub App — authorization flow, state, PKCE, client secret. https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app
4. GitHub Docs, Best practices for creating a GitHub App — credential and token safeguards. https://docs.github.com/en/apps/creating-github-apps/about-creating-github-apps/best-practices-for-creating-a-github-app
5. GitHub Docs, Generating an installation access token for a GitHub App — repository scoping and expiry. https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app
6. GitHub Docs, GITHUB_TOKEN — workflow triggering behavior. https://docs.github.com/en/actions/concepts/security/github_token
7. GitHub Docs, Available rules for rulesets — branch protection and plan-dependent controls. https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets

**End of specification.** The master document captures the approved discovery baseline, not a claim of completed software. Recommendations and open questions require validation and, where they change scope or introduce a service, church approval before implementation.

## Mobile entry links (Viber and other messaging apps)

Share the existing website with `?interface=mobile` appended to a URL to request the mobile layout for that tab/session. For example:

- `https://khvesvb.github.io/lyricos/?interface=mobile`
- `https://khvesvb.github.io/lyricos/songs/?view=search&interface=mobile`
- `https://khvesvb.github.io/lyricos/categories/?interface=mobile`
- `https://khvesvb.github.io/lyricos/popularity/?interface=mobile`

Navigation uses the same website, content, accounts, favorites, collections, history and popularity database. The link adds no Viber identity or account permissions. The mobile override is session-scoped where browser session storage is available, does not rewrite a saved device layout preference, and can be cleared by choosing a layout in Settings. Viber's internal browser is controlled by the Viber client; email authentication and passkeys may require the system browser. No Viber bot, duplicate database, or channel automation is required.
