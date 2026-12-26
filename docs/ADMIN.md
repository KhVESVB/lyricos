# LyricOS administration — Google sign-in, invitation only

The public hymnbook remains on GitHub Pages. The separate online admin service in
`admin/worker/` is designed for Cloudflare Workers and its persistent D1 database.
The service is not active until the church owner deploys and configures it.
The public About page links to the service **only after** the verified HTTPS URL has
been added to `content/church.json`. No secret or invitation is stored in public files.

## Approved access design

- Primary administrator: a verified Google account, configured privately as a secret.
- Invite-only: an administrator adds the exact Gmail or Google Workspace address and chooses
  Administrator or Editor. Google identity is verified using signed ID tokens; the first login
  binds the invitation to Google's immutable subject. Share the admin URL privately with the invitee.
- Administrators may manage invitations, change roles, revoke access, publish, unpublish and delete.
  The primary administrator cannot be demoted or removed via the panel.
- Editors may add, edit and directly publish songs and create thematic tags. They cannot
  manage users, unpublish or delete. Both roles can use the existing multilingual
  song editor, preview, validation, download and chord-chart fields.
- Revision SHA checks prevent silent overwrites of newer repository versions.
  Publish actions commit to the current public repository; GitHub Actions deploys afterwards.
  A committed change is not yet a deployed change. Unpublishing/deleting does not
  erase previous public GitHub history.
- Keep rights-unverified songs and private drafts local. Publication is public.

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
Do not enable preview URLs. The only asset directory is the generated four-file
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
Add the variable in the Build settings and retry. Keep all Google and GitHub
credentials in the Worker's **runtime Secrets**, never in build variables.
Confirm the deployment uses the existing database binding named `DB`.
The service remains setup-required until its runtime secret configuration is complete.

## Step 2 — Google OAuth client

In the church-controlled [Google Cloud console](https://console.cloud.google.com/),
create or select a project and configure Google Auth Platform for a web application.
Use only the basic OpenID and email scopes. Configure the OAuth client with:

- Authorized redirect URI: the exact admin HTTPS origin followed by `/google-callback`.
- If Google requests an authorized JavaScript origin, use that same origin without a path.

An OAuth app in Testing mode only permits Google test users. To support invitation
management entirely in LyricOS, configure Google's external production access for
the basic scopes and satisfy Google's branding/domain requirements. Do not claim
the app is verified if Google has not approved it. If production approval requires
additional steps, keep Google test-user access restricted in the interim. Google
does not need access to Gmail messages or to the GitHub repository.

See [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect).
The client secret stays in the private Worker configuration.

## Step 3 — private repository-scoped GitHub App

Under the repository owner's developer settings, create a **private GitHub App**
installed on **only KhVESVB/lyricos**. Grant Metadata read and Contents read/write
permissions, no organization, Actions, administration or secret permissions.
Generate a private key and record the numeric App ID and numeric installation ID.
The GitHub App does not need user login/OAuth; Google authenticates editors. The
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
npx wrangler secret put GOOGLE_CLIENT_ID --config wrangler.jsonc
npx wrangler secret put GOOGLE_CLIENT_SECRET --config wrangler.jsonc
npx wrangler secret put GITHUB_APP_ID --config wrangler.jsonc
npx wrangler secret put GITHUB_INSTALLATION_ID --config wrangler.jsonc
Get-Content -Raw 'C:\secure\your-github-app-private-key.pem' | npx wrangler secret put GITHUB_PRIVATE_KEY --config wrangler.jsonc
```

Use the exact HTTPS origin without a trailing slash for ADMIN_ORIGIN; enter the
approved primary Google email as BOOTSTRAP_ADMIN_EMAIL. Do not place these values
in `content/church.json`, the source or static Assets. Rotate any credential
accidentally disclosed. Never reuse a personal unrestricted GitHub access token.

For source updates, run the asset prepare command again from the project root,
then deploy the Worker with the private config. Do not upload local secrets or
`wrangler.jsonc` to a public repository.

## Step 5 — verify before linking or publishing real changes

1. Open `/health` on the actual admin HTTPS service; configured means required
   bindings and secrets exist, **not** that live login and writes have been tested.
2. Sign in with the primary Google account, verify role and existing song list.
3. Invite a trusted test editor. Test Google sign-in, denied uninvited sign-in,
   editor inability to manage roles or delete, access revocation and logout.
4. Test a harmless explicitly approved edit to the church's supplied song data
   (no newly added public copyrighted material); check the commit and Pages deploy.
   Confirm stale edits are rejected. Review the live Google OAuth domain,
   GitHub App repository restriction, D1 permissions/limits, Workers logs and audit
   retention. Review abuse controls and set rate limiting as appropriate.
5. Only after live verification, set `content/church.json` → `adminUrl` to the
   verified HTTPS origin. The public About screen will show Administration.
   Keep the repo's existing Pages deployment workflow; no change to song data is needed.

## Tested locally, not production-certified

Tests exercise mocked GitHub and Google endpoints, real RS256 signatures, the SQL
schema using SQLite, OAuth state/nonce and PKCE, token validation, invitation
binding, admin/editor boundaries, CSRF/origin checks, revocation, safe revision
handling, and repo-scoped writes. The login code limits attempts per client in
five-minute buckets. D1 stores hashed session/state tokens and private audit rows.
The session expires after eight hours; membership is rechecked every request.
A real OAuth client, installation, D1 binding and deployed Worker still require
live integration verification. Use Cloudflare monitoring/abuse controls, rotate
secrets, and back up D1 before production. This is not an independent security audit.

## Existing local offline editor

No account or online write capability is required:

```powershell
$env:AUTHOR_LOCAL='1'; npm run admin
```

Open http://localhost:8787; edit and download JSON, then use the existing GitHub
workflow to publish authorized material. The local editor is bound to loopback and
cannot publish directly. The previous experimental GitHub-login Node server is
retired in favor of the invitation-only Google Worker.
