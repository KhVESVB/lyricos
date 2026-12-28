# Global song popularity

The public homepage shows the ten most-opened published songs in the current
calendar year, descending, with stable song-ID tie breaks. **Рейтинг пісень**
(`/popularity/?year=2026`, and similarly for later years) lists every currently
published song with recorded openings for the selected year, including its
rank. The current year can also be selected there. The ordinary song directory
retains its existing search and alphabetical ordering. Years with no recorded
opens show an honest empty state; no recent songs are presented as ranked.

The year boundary is January 1 at midnight in Europe/Kyiv. The server assigns
the year, not a request parameter. The site changes its current-year display
automatically (including when a visible page remains open over midnight).
Offline visitors see only the last downloaded ranking for the selected year;
exact counts are cached separately by year and only in an active user's account.
Public responses contain ranked IDs and year, never exact opening counts.
Approved users see the number beside an eye icon. Guests see a clickable eye
with a registration/sign-in dialog; access to the songs themselves is unrestricted.

A separate public Cloudflare Worker and D1 database store only aggregate song
IDs, calendar years and opening counts. The original `song_opens` table is
retained intact as the 2026 baseline; `annual_song_opens` stores new openings by
year. The 2026 query sums its original baseline with new 2026 openings without
copying or resetting any rows. The creation of the new table is automatic and
idempotent. Later years start empty; earlier years remain available without
manual migrations or maintenance. Existing aggregate counts cannot be split by
dates, so all pre-upgrade counts are assigned to 2026, the launch year.

The registered-user upgrade adds a separate ACCOUNTS database binding; it never
binds the admin database. Never add GitHub credentials or change the private
admin application's Access policy. No login, cookies, emails, visitor IDs or raw
IP addresses are stored by the counter. A transient Cloudflare rate limiter uses
the request IP; this is approximate usage, not a precise count of unique people.
Reopening the same song within five minutes in the same browser and year does not
increment it again; failed/offline events aren't queued. Only valid published IDs
from the current repository are accepted; removed songs are excluded from public
rankings. Counts begin at activation; earlier openings cannot be reconstructed.

## One-time Cloudflare setup (Free plan)

1. Create a separate D1 database named **lyricos-popularity** in Storage &
   databases → D1. Copy its database ID. The tables are created automatically,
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
   - Build variable: `ACCOUNTS_DATABASE_ID` = the separate accounts D1 UUID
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
   Verify the aggregate through `/v1/popular` (current year) or
   `/v1/popular?year=2026`. All visitors receive the year and ranked IDs; exact
   counts are returned only for authenticated approved users. See REGISTERED_USERS.md. No Admin or GitHub permissions are used.

Free quotas are account-wide. Do not upgrade to a paid plan; if a quota is
exhausted, the counter fails gracefully and the hymnbook continues to work.
The rate limiter limits casual inflation, not determined distributed abuse.
