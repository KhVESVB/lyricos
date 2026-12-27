# LyricOS administration — Passwordless email, invitation only

The public hymnbook remains on GitHub Pages. The separate online admin service in
`admin/worker/` is designed for Cloudflare Workers and its persistent D1 database.
The service is not active until the church owner deploys and configures it.
The public About page links to the service **only after** the verified HTTPS URL has
been added to `content/church.json`. No secret or invitation is stored in public files.

## Approved access design

- Primary administrator: a verified email address, configured privately as a secret.
- Invite-only: an administrator adds the exact email address in LyricOS and chooses
  Moderator or Editor. A moderator may invite Editors only. Also add the same email to the Cloudflare Access application
  allowlist. Cloudflare emails the one-time PIN and signs an application JWT; LyricOS
  verifies that token and binds the invitation to its Access subject. Share the admin URL
  privately with the invitee. Do not use an Everyone or Bypass policy. New invitations
  require these two allowlist steps; no broad Access-management API credential is needed.
- Exactly one administrator: the configured bootstrap owner. This administrator
  can appoint or remove moderators, manage editors, change roles, publish,
  unpublish, delete and review songs. The owner cannot be demoted or removed
  through the panel, and no invitation can grant administrator status.
- Moderators have the same content, review, taxonomy and activity permissions
  as the administrator, but may only invite or revoke Editors. They cannot
  change roles or remove the administrator or another moderator.
- D1 retains its existing role constraint for compatibility: the persisted
  `admin` value grants moderator permissions to every non-owner member;
  only the bootstrap email is interpreted as administrator. Existing non-owner
  admins therefore become moderators automatically. Do not roll back to a
  pre-moderator Worker version without first removing moderator memberships.
- Editors may add, edit, import, classify and directly publish songs. They cannot
  manage taxonomy definitions, access activity history, manage users, unpublish or delete. All three roles can use the existing multilingual
  song editor, preview, validation, download and chord-chart fields.
- Revision SHA checks prevent silent overwrites of newer repository versions.
  Publish actions commit to the current public repository; GitHub Actions deploys afterwards.
  A committed change is not yet a deployed change. Unpublishing/deleting does not
  erase previous public GitHub history.
- Keep rights-unverified songs and private drafts local. Publication is public.

## Dashboard and editing workflow

The new dashboard is bilingual (UA/RO) and supports system/light/dark themes.
Search/filter the song table, select records to add or remove a category or tag,
or open a song in the tabbed editor. The chord preview does not generate chords;
visual insertion places a user-entered chord at the selected lyric position, and
ChordPro mode allows direct editing. Drafts are automatically saved per account
in the current browser tab's session storage (local storage for the local-only
editor); export JSON for durable backup. Closing the tab or signing out can
remove those drafts. Publication remains explicit.

Import accepts TXT, common ChordPro files (standard section/title/key/tempo
directives) and existing LyricOS JSON. Review each record, edit or remove
invalid ones, then publish a batch of at most 30 new songs; duplicate IDs are
rejected. Large batches may exceed the 512 KB request limit; split them. No
automatic replacement of existing records occurs.

The administrator and moderators can create/rename/delete/merge bilingual taxonomy entries;
deletions and merges rewrite affected song references atomically in one Git
commit. The song index exposes revision SHAs and only summary metadata. The
Worker snapshots the branch, validates against its live taxonomy, builds a
single tree/commit, checks membership again, and moves the branch using a
non-forcing fast-forward update, rejecting concurrent branch changes. All
writes and role restrictions are enforced server-side. Activity history is
private and administrator/moderator-only. GitHub Pages deployment is asynchronous.

## Dedicated editor workspace

The existing Worker serves `/editor/` for song editors. Editors signing into
the root URL are automatically redirected there; the administrator and moderators can reach both
the full administration panel and the focused editor through the workspace link.
The new-song wizard has five stages: title/language, lyrics/translations,
optional chords, classifications, and validation/publication or review.
Existing songs open in a simplified split-screen editor with collapsible sections
and a focus mode. Keyword-based category/tag hints and title-based duplicate
checks run locally and do not apply changes automatically. Spellcheck uses the
browser's installed language dictionaries; no external AI service is required.

Private cloud drafts synchronize per signed-in user's email in D1, with optimistic
revision checking to prevent two devices silently overwriting one another.
The editor also retains a browser-session fallback while a draft is unsynchronized;
wait for the cloud-saved indicator before switching devices or closing a tab.
There is a limit of 50 cloud drafts per account, 250 KB per draft or review,
and 30 pending reviews per account. Personal drafts are never visible to other
editors, moderators or the administrator. Review submissions are separate, explicitly shared
private snapshots visible to the submitting user, administrator and moderators. Editors
can either publish directly or submit a validated snapshot for optional review.
The administrator or any moderator can return with feedback or approve and publish
the snapshot. The first decision atomically claims the pending request; another
concurrent decision returns a conflict. The reviewing account is recorded.
Publication rechecks the base song revision and permissions, so stale reviews
cannot overwrite newer public changes. Returning a review never publishes it.
If a review is stuck processing, the administrator or a moderator can return it after five
minutes, but must first verify GitHub history; a commit may have succeeded.
No review notes, identities, or draft payloads are copied into public GitHub
commits. The existing D1 binding and Access policy are reused; the service
creates the new tables/indexes idempotently on first authenticated workspace use.
No new hosting service or secrets are needed.

## Step 1 — free Cloudflare account and D1

Use a church-controlled Cloudflare account and select Workers Free. See
[Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
and [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/).
Free workloads and storage are limited; do not enable paid plans without approval.

Install Node.js 22 or later. Clone or download the current LyricOS repository,
open its project directory, and run:

```powershell
node admin/worker/prepare.mjs
cd admin/worker
npx wrangler login
npx wrangler d1 create lyricos-admin
Copy-Item wrangler.example.jsonc wrangler.jsonc
```

Copy the database ID returned by Wrangler into the **ignored local**
`wrangler.jsonc`, replacing the placeholder. No key is needed for this file.
Initialize the actual remote database, then deploy the intentionally inactive service:

```powershell
npx wrangler d1 execute lyricos-admin --remote --file=schema.sql --config wrangler.jsonc
npx wrangler deploy --config wrangler.jsonc
```

Record the exact HTTPS workers.dev address. The service returns setup-required until
the required secrets are configured. Do not link it from the public site yet.
Do not enable preview URLs. The only asset directory is the generated UI-only
`public/` directory; do not substitute the entire repository or build directory.

### Alternative: deploy using Cloudflare's GitHub integration

After creating the database and initializing it with `schema.sql` in its dashboard
Console, create a Worker named `lyricos-admin` using the Hello World starter.
In the Worker's Settings → Builds, connect only the `KhVESVB/lyricos` repository.
Use the main branch and project root, with these settings:

- Build command: `node admin/worker/prepare.mjs --cloudflare-build`
- Deploy command: `npx wrangler deploy --config admin/worker/wrangler.jsonc`
- Build variable: `D1_DATABASE_ID` = the already-created database's UUID (from its
  dashboard Overview). This is not a runtime secret or a credential. Do not commit it.
- Disable non-production branch builds/preview deployments.
- Optionally restrict build trigger paths to admin code, the shared stylesheet,
  and shared model code; song-only commits don't need to redeploy the Worker.

If the first build runs before the variable is added, it intentionally fails.
Add the variable in the Build settings and retry. Keep all Access and GitHub
configuration in the Worker's **runtime Secrets**, never in build variables.
Confirm the deployment uses the existing database binding named `DB`.
The service remains setup-required until its runtime secret configuration is complete.

## Step 2 — Cloudflare Access: one-time PIN

Use [Cloudflare Zero Trust](https://one.dash.cloudflare.com/) with the existing
account. Choose the free plan (currently limited to 50 users) if appropriate;
do not activate a paid plan without approval. Set up a team name.

1. In Zero Trust, configure the One-time PIN identity provider under
   Integrations → Identity providers (the menu may also be called Settings →
   Authentication). See [One-time PIN](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/).
2. Protect **only** the LyricOS admin Worker, not the public hymnbook or every
   Worker. Use the Worker's Access or Domains & Routes settings, or create a
   hostname-based self-hosted Access application for its exact workers.dev
   hostname. See [Cloudflare Access for Workers](https://developers.cloudflare.com/workers/configuration/cloudflare-access/).
3. Set an Allow policy with **Emails** containing only the approved primary
   administrator address initially. Do not use Everyone, Bypass, service tokens,
   or unrestricted email domains. Require or select One-time PIN as the only
   login method in the application. Use an eight-hour or shorter session.
4. Record the team's exact HTTPS origin ending in `cloudflareaccess.com` and
   the application Audience (AUD) tag. Obtain the AUD from the specific Access
   application's Additional settings. Neither value is a password; configure
   both privately as runtime settings.
5. Cloudflare delivers the codes; there is no separate email provider, Google
   Cloud project, or password database.

LyricOS validates each signed Access application token against the expected
team's public signing keys, audience and expiry. It rejects service/global
tokens and unverified email headers. The membership table is checked before
every protected API operation and rechecked before public writes. The first
login activates an invited member; the existing schema's legacy `google_sub`
column name now stores the Access subject, avoiding a database migration for
this previously unconfigured deployment. The old OAuth tables are unused, and
the old Google sign-in endpoints are removed. Do not reuse this transition on
an installation that already has Google-bound members without a migration.

For every added editor or moderator, invite in the LyricOS panel and add
the email to the Access policy. Neither allowlist alone is sufficient. To
revoke access, remove from LyricOS (effective for role-protected operations
immediately) and remove from the Cloudflare policy; revoke Access sessions
there if necessary. The user-facing logout routes to Access's logout endpoint.
There is intentionally no broad permission to change Access policies from the app.

## Step 3 — private repository-scoped GitHub App

Under the repository owner's developer settings, create a **private GitHub App**
installed on **only KhVESVB/lyricos**. Grant Metadata read and Contents read/write
permissions, no organization, Actions, administration or secret permissions.
Generate a private key and record the numeric App ID and numeric installation ID.
The GitHub App does not need user login/OAuth; Cloudflare Access authenticates editors. The
Worker requests short-lived installation tokens with Contents write permission
and the single repository restriction. Store the downloaded private PEM securely.

[GitHub App installation tokens](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app).

## Step 4 — private secrets, never GitHub commits

In the same `admin/worker` local directory, use the Cloudflare dashboard secret
controls or the following commands. Each command prompts for the value; never
paste credentials into a chat, public issue, source file or browser console.

```powershell
npx wrangler secret put ADMIN_ORIGIN --config wrangler.jsonc
npx wrangler secret put BOOTSTRAP_ADMIN_EMAIL --config wrangler.jsonc
npx wrangler secret put ACCESS_TEAM_DOMAIN --config wrangler.jsonc
npx wrangler secret put ACCESS_AUD --config wrangler.jsonc
npx wrangler secret put GITHUB_APP_ID --config wrangler.jsonc
npx wrangler secret put GITHUB_INSTALLATION_ID --config wrangler.jsonc
Get-Content -Raw 'C:\secure\your-github-app-private-key.pem' | npx wrangler secret put GITHUB_PRIVATE_KEY --config wrangler.jsonc
```

Use the exact HTTPS origin without a trailing slash for ADMIN_ORIGIN; set ACCESS_TEAM_DOMAIN to the exact Cloudflare Access team HTTPS origin and ACCESS_AUD to the app audience tag; enter the
approved primary email as BOOTSTRAP_ADMIN_EMAIL. Do not place these values
in `content/church.json`, the source or static Assets. Rotate any credential
accidentally disclosed. Never reuse a personal unrestricted GitHub access token.

For source updates, run the asset prepare command again from the project root,
then deploy the Worker with the private config. Do not upload local secrets or
`wrangler.jsonc` to a public repository.

## Step 5 — verify before linking or publishing real changes

1. Open `/health` on the actual admin HTTPS service; configured means required
   bindings and secrets exist, **not** that live login and writes have been tested.
2. Sign in using the primary email and One-time PIN, verify role and existing song list.
3. Invite a trusted test editor in both allowlists. Test passwordless sign-in, denied uninvited sign-in,
   editor inability to manage roles or delete, access revocation and logout.
4. Test a harmless explicitly approved edit to the church's supplied song data
   (no newly added public copyrighted material); check the commit and Pages deploy.
   Confirm stale edits are rejected. Review the live Access team, application policy, OTP and audience,
   GitHub App repository restriction, D1 permissions/limits, Workers logs and audit
   retention. Review abuse controls and set rate limiting as appropriate.
5. Only after live verification, set `content/church.json` → `adminUrl` to the
   verified HTTPS origin. The public About screen will show Administration.
   Keep the repo's existing Pages deployment workflow; no change to song data is needed.

## Tested locally, not production-certified

Tests exercise a mocked Cloudflare Access signing-key endpoint and GitHub API,
real RS256 signatures, the SQL schema using SQLite, application-token validation
and issuer/audience/expiry checks, invitation binding, administrator/moderator/editor boundaries, concurrent review decisions,
CSRF/origin checks, revocation, revision handling, and repository-scoped writes.
Cloudflare handles code delivery, OTP rate limits, and its own session expiry.
D1 stores private membership and audit rows; LyricOS rechecks membership on each
protected request. The real Access policy, email delivery, installation, D1
binding and deployed Worker require live integration verification. Use Cloudflare
monitoring, rotate secrets, and back up D1. This is not an independent security audit.

## Existing local offline editor

No account or online write capability is required:

```powershell
$env:AUTHOR_LOCAL='1'; npm run admin
```

Open http://localhost:8787; edit and download JSON, then use the existing GitHub
workflow to publish authorized material. The local editor is bound to loopback and
cannot publish directly. The previous experimental GitHub-login Node server is
retired in favor of the invitation-only email-authenticated Worker.
