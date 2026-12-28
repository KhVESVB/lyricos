# Registered public users — staging and deployment

Public users are **not** staff members. The public songbook remains anonymous for
song browsing, search, projection of individual songs, and annual rankings (homepage top ten and full year archives).
Favorites, collections, personal reading history and exact aggregate opening
counts require approved account status. The public popularity endpoint delivers
only the year and ordered song IDs to visitors; a valid active-account bearer token is
required for counts. Existing approximate five-minute opening deduplication is
unchanged within each Kyiv calendar year. No published song content or staff role changes are needed.

## Important before activating

Cloudflare Access's free plan has an account-wide 50-user limit; staff count
toward it, and email-verified users awaiting approval may also consume seats.
The owner selected a hard cap of 49 ordinary registered accounts. Pending, active, suspended and rejected accounts reserve a place; deleting an ordinary account frees a place. The database enforces the cap atomically, and existing users can still sign in at capacity. The app cap is separate from Cloudflare's seat limit; OTP verification can consume a Cloudflare seat before registration, and existing staff also consume seats. The actual available total under the free plan may be lower. Manage unused Access seats separately; do not increase paid allowances.
Do not enable paid billing automatically. If more users are expected, use a
public-user authentication provider intended for larger consumer populations
instead of an open Access application. The existing staff app must stay private.

## Cloudflare configuration

1. Create a new D1 database, **lyricos-accounts**. Copy its UUID.
   Do not reuse the administrator or popularity database. The account tables
   initialize automatically. Contacts and personal collections are not written
   to GitHub or the aggregate count database.
2. Create a new Worker **lyricos-login** on the existing account (the expected
   URL is `https://lyricos-login.scet-35c.workers.dev`). Connect to the repository.
   Initially choose `registered-users` as this Worker's production branch so
   the login Worker can deploy safely before the public site changes. After
   the feature is merged, switch this Worker's production branch to `main`.
   Set repository root path, build command `node accounts/prepare.mjs`,
   deploy command `npx wrangler deploy --config accounts/wrangler.jsonc`.
   Set build variable `ACCOUNTS_DATABASE_ID` to the new D1 UUID.
   Disable previews. Do not activate the public flow until the Worker is
   configured and the staff and public Workers share the new accounts binding.
3. Create a separate Cloudflare Access self-hosted application called
   **LyricOS User Login**, destination Worker `lyricos-login`, production
   and previews. Select the One-time PIN identity provider only. Allow
   **Include → Login Methods → One-time PIN** (all verified emails), NOT
   a Bypass policy. This allows email verification only, never access to
   staff APIs or approval of a user account. Never change the existing
   LyricOS Admin Access application or its invite-only policy.
   Set runtime secrets `ACCESS_AUD` (new application's AUD tag) and
   `ACCESS_TEAM_DOMAIN` (existing https://…cloudflareaccess.com team URL).
   The callback validates signed Access JWTs for this exact audience,
   and uses a two-minute single-use proof-of-possession code with a
   browser-held verifier to return to the public application.
4. In the existing **lyricos-popularity** Worker Builds variables add
   `ACCOUNTS_DATABASE_ID` (same new UUID). Keep all existing build settings
   and COUNT database binding. Do NOT enable Access on this public API.
5. In the **lyricos-admin** Worker Builds variables add
   `ACCOUNTS_DATABASE_ID` (same new UUID). Keep all existing runtime
   secrets, staff policy, and DB binding intact. The two existing build
   preparation scripts require the ACCOUNTS binding to prevent a future build from silently disconnecting accounts; no SQL
   changes are necessary in the staff DB.
6. Merge the staged feature branch into main when the setup is ready; ensure
   the three Worker builds and GitHub Pages build deploy successfully. Verify
   /v1/account/health from the public origin, then register a test account,
   approve it via Admin → Користувачі, test a second device, suspend it,
   and confirm the endpoint stops supplying counts. Verify the existing
   staff login and anonymous navigation independently.
   Never use actual private key material in source or public build logs.

## Behavior and limits

* Passwordless email verification, first/last name and mandatory unverified
  phone; a clear consent prompt explains the use of personal data.
* Pending accounts cannot access private features. Admin or moderator
  can approve, reject, suspend, reactivate, and delete ordinary users.
  The first approval/rejection wins atomically. Editors cannot read
  contact details or change user accounts. Staff roles remain in Команда.
* Registered users can update contact details, change email only with a new
  verified email, export their personal library, and request deletion.
  Email changes revoke other device sessions. Cloudflare's logout flow used
  for fresh email OTP may also log out an existing staff Access session.
* Offline edits use a device-local pending operation queue; different
  favorites/collections merge on reconnect. Concurrent edits to the same
  collection are last-synchronized-wins. Active sessions last 30 days;
  private offline cache is allowed for up to seven days after last validation
  and no longer than the session. Offline devices cannot detect remote
  suspension immediately. Signing out clears the account data on the device.
  Account changes and sync require an internet connection; personal content
  remains accessible offline for previously verified active users only.
* Existing locally saved favorites and collections are retained as a
  one-time optional import on that device after approval.
* Guest rankings use ordered IDs; no numeric counts are downloaded to
  unauthenticated users. Previously fetched counts cannot be retroactively
  removed from already downloaded older versions; the new front end clears
  the legacy cache.
* Phone is shown only on the account profile and manager contact directory.
  The user directory is limited to 1,000 most recent accounts (pending first).
* Real email delivery, Access logout redirect, actual D1 and mobile/PWA
  sync need verification after staging infrastructure is configured.

## Optional fast sign-in (passkeys)

Approved ordinary accounts can enroll up to ten passkeys from **Профіль →
Швидкий вхід**. Adding or removing credentials requires an email verification
within the last 15 minutes; use the profile's email confirmation button when
necessary. Passkey login does not grant permission to manage credentials.
The browser and device choose Face ID, Touch ID, fingerprint, device PIN,
Windows Hello or another compatible authenticator. No biometric or device
PIN is sent to LyricOS. Email OTP remains available for enrollment, recovery
and devices without passkey support. The staff Access application is unchanged.

The public Worker verifies WebAuthn using the pinned SimpleWebAuthn server
library, the exact HTTPS origin and RP ID, required user verification,
single-use five-minute challenges, credential public keys and signature
counters. Credentials must be discoverable. Removing a credential invalidates
sessions created with it; deleting an account removes its credentials;
changing the account email revokes existing credentials. Pending, rejected
and suspended accounts cannot sign in with passkeys. Offline behavior retains
the existing limited cached-session policy; fast sign-in itself needs Internet.

The RP ID is `khvesvb.github.io` (the GitHub Pages host, not the path).
Moving the site to a different hostname will require passkey enrollment again.
The new D1 tables are created automatically with the existing account schema,
without touching the song corpus or staff database. npm dependencies are
pinned in the lockfile; run `npm ci` before local builds and tests.
Test enrollment and sign-in on actual Apple and Android devices after all
Worker and Pages deployments complete.
