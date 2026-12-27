# Global song popularity

The public landing page ranks published songs by total recorded opens, descending.
A tie falls back to newest addition and then stable song ID. The homepage shows ten
songs; the full song directory keeps its existing search and alphabetical ordering.
Until there are counts, recently added songs are the fallback. Offline visitors see
the last aggregate ranking this browser downloaded or the recent-song fallback.

A separate public Cloudflare Worker and separate D1 database store only song IDs
and cumulative opens. The registered-user upgrade adds a separate ACCOUNTS database binding; it never binds the admin database. Never add GitHub credentials or
change the private admin application's Access policy. No login, cookies, emails,
visitor identifiers, or raw IP addresses are stored by the counter. A transient
Cloudflare rate limiter uses the request IP; this is an approximate usage ranking,
not a precise count of unique people. Reopening the same song within five minutes
in the same browser does not increment it again; failed/offline events aren't queued.
Only valid published IDs from the current repository are accepted. Counts begin at
activation; historical openings cannot be reconstructed.

## One-time Cloudflare setup (Free plan)

1. Create a separate D1 database named **lyricos-popularity** in Storage &
   databases → D1. Copy its database ID. The table is created automatically,
   so no SQL console or manual migration is required.
2. Create a new public Worker named **lyricos-popularity**, connected to
   the existing GitHub repository KhVESVB/lyricos, branch main. If that
   repository is already connected elsewhere, create a Hello World Worker
   and use its Settings → Builds → Connect.
3. Configure Workers Builds with these settings:
   - Path: `/` (repository root)
   - Build command: `node popularity/prepare.mjs --cloudflare-build`
   - Deploy command: `npx wrangler deploy --config popularity/wrangler.jsonc`
   - Build variable: `POPULARITY_DATABASE_ID` = the new D1 database UUID
   - Preview builds: disabled
   - API token: new Workers Builds token with access to the new Worker
   Leave production branch builds enabled. Do not limit build triggers to the
   popularity directory: new or unpublished songs must refresh the ID allowlist.
4. Ensure the Worker is public (not protected by the LyricOS Admin Access app).
   Verify the Worker URL is exactly
   `https://lyricos-popularity.scet-35c.workers.dev`.
5. Open `https://lyricos-popularity.scet-35c.workers.dev/health`. It
   must report `{"status":"configured","publishedSongs":...}`. Open the public
   songbook, click a published song, wait briefly and reload the homepage.
   Verify the aggregate through `/v1/popular`, which exposes song IDs and counts
   only for authenticated approved users; unauthenticated users receive ranked IDs without numbers. See REGISTERED_USERS.md. No Admin or GitHub permissions are used.

Free quotas are account-wide. Do not upgrade to a paid plan; if a quota is
exhausted, the counter fails gracefully and the hymnbook continues to work.
The rate limiter limits casual inflation, not determined distributed abuse.
