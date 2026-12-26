# Avandar desktop on Tauri 2

**Proposal, revised 2026-12-26.** This replaces the August port proposal.
The [roadmap](../roadmaps/2026-12-26-desktop-tauri-roadmap.md) owns sequencing
and the owner's decisions. The [offline-first design](2026-12-26-offline-first-architecture-design.md) owns offline
operations, permissions, sync and conflicts. This document defines what runs
on the device and what the shell offers that layer.

Ship the same React product on macOS 15+ (Apple Silicon and Intel) and
Windows x64 (qualify Windows 11). Use one Tauri window, one native session,
one copy of each dataset revision and one query engine. Use the system
browser for sign-in. The first install needs a connection to establish
identity. After that, reopening local work must survive a restart with no
network and empty browser storage while local access is valid.

**Two different kinds of extension matter.** Build a small fixed set of
DuckDB capabilities into the native product. Avandar marketplace plugins
are data and web code. Thousands of them can use those capabilities without
adding thousands of libraries to the installer. Shipping downloaded code
depends on a sandbox test described [below](#marketplace-plugins).

Build locally now. Finish every check possible with temporary keys before
asking for developer accounts, real signatures, hands-on tests or launch.
No desktop CI builds until the local work is ready and the first public push
is authorized. Bring `develop` into `feat/tauri` throughout. Only the owner
merges the other way in the final stage. D7 keeps current dashboards in
scope. A separate follow-up roadmap replaces them with Data Pages before
the owner-only stages. Repeat affected checks after that work.

| Reader's question | Where to look |
| --- | --- |
| What would break in a direct port? | [Code seams](#what-a-straight-port-would-miss) and [product coverage](#product-coverage-and-silent-failure-checks) |
| How does an offline restart work? | [Sign-in](#sign-in-once-open-the-same-profile-offline), [native storage](#native-storage-and-the-offline-contract) and [the offline interface](#services-offered-to-the-offline-layer) |
| Which extensions need a build? | [DuckDB inventory](#which-duckdb-extensions-ship), [Mac loading](#why-the-mac-refuses-spatial) and [marketplace plugins](#marketplace-plugins) |
| What can be verified before certificates? | [Risks](#decisions-and-risks-to-test-first), [updates](#updating-an-installed-app), [test evidence](#how-to-prove-readiness) and [owner stages](#what-still-requires-the-owner) |

## What runs where

```text
System browser                    Bundled React UI in one main webview
sign-in, Picker, checkout         routes, editors, charts, MapLibre, WebLLM
       |                                      |
       | wake-up notice              models, parsers, QETL, plugin host
       |                                      |
       |                           platform clients and offline layer
       |                                      |
       v                              typed commands and channels
+----------------------- Tauri / safe Rust --------------------------+
| lifecycle, native menus, dialogs, scoped handles, recovery, updater |
|                                                                    |
| session and profile      SQLite adapter       query broker         |
|    |       |                  |                   |                |
| OS vault   |             metadata, drafts     approved relations    |
|            |                  +------ file store -+                |
|      project transport               imports, Parquet, snapshots   |
+------------|--------------------------------------|----------------+
             v                                      |
   Supabase Auth / Data API / RPC /                 v
   Functions / Storage                 confined DuckDB helper
```

The browser has its own web session. A return link never transfers that
session to the window. Unauthenticated downloads for maps, models and
updates use separate, purpose-limited clients.

Keep the web build and its behavior. Reuse forms, routes, parsers, typed
clients, QETL and the test corpus. Replace the desktop runtime and its
adapters. A Node sidecar would preserve the native dependency, process
supervision and packaging work we are removing. A privileged plugin per
screen would duplicate the product in Rust. Prefer a few typed services
with one owner each. Follow [the Rust rules](../rules/rust.md), including
safe crates for OS calls, bounded queues and no first-party unsafe code.

### Decisions and risks to test first

| Choice | Alternative and reason | First evidence that could change it |
| --- | --- | --- |
| One host with a confined analytics helper | In-process execution shares the session's privileges with untrusted input. A general-purpose second runtime adds packaging and supervision work. | T05 and T10 must show bounded scans, isolation and editor parity. Failure blocks native queries on that target. |
| Browser OAuth with PKCE and a one-use HTTPS return | A loopback listener needs port registration compatible with [exact redirects](https://supabase.com/docs/guides/auth/oauth-server/getting-started). A direct scheme callback puts the code in Windows arguments. | Prove local Auth, return handling and RLS by T06. The OAuth server is in beta. Finish the user journeys at T14. |
| Generated operation IDs, one native transport | A general fetch proxy exposes too much. Handwritten commands per screen drift as routes change. | T08 needs a working upload, stream, custom CRUD call and denied request before broader cutover. |
| Native acquisition for map assets | A webview allowlist covers known providers but cannot safely accept arbitrary user templates. | T13 and T24 test provider terms, redirects, proxies, a missing network and a blank background. |
| Build spatial in. Keep downloaded plugins isolated. | Native modules have process privileges. Trusted downloaded React also gets the host's UI privileges. These are separate owner choices. | Mac linkage by T10, sandbox by T13 and Windows in T33. See [maps](#why-the-mac-refuses-spatial) and [plugins](#marketplace-plugins). |
| Reuse WebLLM | A second native AI runtime is outside this release. | T16 must show a full offline turn after restart on a supported GPU. Unsupported hardware gets an explanation. |
| Separate signed trial and stable channels | A shared profile lets trial updates affect durable public work. | T28 to T30 must survive interrupted replacement, missed key rotation and incompatible schema. No release until recovery works. |

Windows is the biggest schedule risk. Write each Windows path alongside
its Mac equivalent and record untested cases. T33 is the first Windows
build and the first native Intel and macOS 15 evidence. Reserve time to
repeat earlier checks there before starting the final rehearsal.

### What a straight port would miss

A local debug `.app` builds. The [trial entry](../../apps/desktop/src-tauri/src/lib.rs)
starts a default builder. DuckDB and keyring are probes. The
[config](../../apps/desktop/src-tauri/tauri.conf.json) builds the ordinary
web distribution, selects a main capability and has no release CSP or
macOS 15 floor. The [spike workflow](../../.github/workflows/desktop-tauri-spike.yaml)
provides a build recipe. Installed behavior remains untested.

| Existing seam | Silent failure if reused unchanged | Required change |
| --- | --- | --- |
| [Entry](../../src/main.tsx), [platform check](../../shared/platform/isDesktop.ts), [provider](../../src/config/platform/PlatformProvider/PlatformProvider.tsx) | The entry registers the PWA and Dexie. It never mounts this provider. The old marker comes from Electrobun. A module singleton can bind to web before the first render. | Select a desktop build entry before importing clients. Initialize the registry before router guards, mount the provider with that same instance and check a native handshake. Never fall back to web on an IPC error. |
| [CRUD factory](../../shared/RdbCrudClient/createRdbCrudClient.ts), [table manifest](../../apps/desktop/sync/syncable-tables.ts) | Basic CRUD picks SQLite even for absent tables. Custom methods and the Supabase mixin still receive the web client. A screen can read from two places and save to a third. | Route standard and extended operations through the same shared policy. Require a classified local or server path. Until local coverage exists, use the native online path with explicit offline errors. |
| [APIClient](../../src/clients/APIClient.ts), [raw responses](../../src/clients/fetchEdgeFunctionRoute/fetchEdgeFunctionRoute.ts), [auth](../../src/clients/AuthClient/AuthClient.ts) | Early adapter selection, JSON encoded twice, browser session lookups, password updates and expiry handling bypass the intended runtime. | Bind once, encode once. Replace session-bearing interfaces, including recovery, with identity and operation APIs. |
| Direct network and session reads | [Analytics](../../src/lib/analytics/AnalyticsClient.ts) quietly skips missing sessions. Chat, session recovery, [refresh](../../shared/ServerApiClient/ServerApiSessionRefresher.ts), [catalog preview](../../src/lib/openData/fetchCatalogListingPreview/fetchCatalogListingPreview.ts), [Parquet acquisition](../../src/clients/qetl/wrappers/DatasetParquetWrapper/DatasetParquetWrapper.ts) and [tus uploads](../../src/clients/storage/DatasetParquetStorageClient/startDatasetUpload.ts) can bypass APIClient. An anonymous read can return no rows. | Inventory direct fetch, SDK use, URL generation and third-party upload clients. Replace them with identity, queued event, catalog acquisition and native transfer operations. Test a lost session explicitly. |
| [Shared DuckDB type](../../shared/platform/types/DuckDbClient.types.ts), [real methods](../../src/clients/DuckDbClient/duckDbClientMethods.types.ts) | Four methods and a placeholder query cannot cover direct imports of the WASM singleton, its leases, views, page callbacks, files and Arrow results. | Route the real facade and helpers through a selected backend. Remove browser connection callbacks and whole-blob assumptions from shared callers. |
| [Dexie v11](../../src/db/dexie/dexieVersions/dexieVersions.ts), [query persister](../../src/components/providers/AvandarQueryClientProvider/queryPersister/queryPersister.ts) | Local datasets, public snapshots, both relation cache tables, consent and clarification records can disappear independently of SQLite. A successful query cache can also outlive authorization. | Put durable state under the native profile. Use React Query in memory over it. Clear state before switching principals. |
| [HTML](../../index.html), [Vite](../../vite.config.ts) | Fonts, Featurebase, PWA runtime caching, remote extensions and browser globals assume a web origin. A cached developer machine masks missing assets. | Build a desktop HTML entry with local fonts, workers, locale chunks and icons. Exclude web-only scripts and service worker registration. Test reload on a deep route with a clean webview data directory. |

Use one compiled native configuration per channel. Bind bundle ID, project,
publishable key, OAuth client, scheme, web origin, flags and update trust
to it. Return public display settings, origin and channel at handshake.
Compare the expected build identity before opening data. Never derive
desktop links, QR codes or mock switches from a second Vite environment.
Scan the renderer for project credentials, SDK initialization, unexpected
endpoints and test flags.

### Window and lifecycle

Use [WKWebView and WebView2](https://v2.tauri.app/reference/webview-versions/).
Keep normal Windows decorations and shortcuts. On Mac reserve space for
traffic lights and a drag region clear of the slate toolbar. Clamp saved
bounds to attached displays. Provide native About, File, Edit, View, Window,
Help and Quit actions where conventional, keyboard access, standard editing,
zoom and context menus. Treat print as an optional addition. Generate labels from Lingui and refresh on
language change. Preserve the [app shell](../nomenclature/app-shell-nomenclature.md),
focus, right-to-left layout, reduced motion and high DPI behavior.

Register [single instance](https://v2.tauri.app/plugin/single-instance/) first,
with its deep-link feature. Parse only a single recognized return URL from
a Windows relaunch. Ignore other arguments and the working directory.
Stage links before webview creation. Focus the
existing window on relaunch and recreate it on Mac reopen if closed. One
process also takes an exclusive profile lock before database work. Boot the
minimal window independently of data services. Show each service's typed
status, retry and support export even if login, migration or DuckDB fails.
Keep a small bundled recovery page for startup failures before React mounts.

Use one close coordinator for menu quit, window close, relaunch and update.
Ask on unsaved edits or active imports. Allow stay, save, or explicit discard
where safe. Stop new work, checkpoint or cancel transfers, finish or roll back
transactions, close handles and join workers. A forced exit may skip all of
this. Persist drafts incrementally. On resume or clock change, check credential
freshness and reachability before new remote work. A network hint alone
cannot prove connectivity.

### Trusted surface and IPC

- Restrict release navigation to the exact bundled entry and internal routes.
  Reject external navigation with `on_navigation` and deny popups separately
  with [on_new_window](https://docs.rs/tauri/latest/tauri/webview/struct.WebviewBuilder.html#method.on_new_window).
  Deny new webviews, redirects out, general shell, filesystem, HTTP, SQL,
  credential, process, global event and updater permissions. Use Rust APIs
  internally. One explicit capability for the main webview grants the minimum
  actions. Replace `core:default`. Declare every app command through
  [AppManifest::commands](https://v2.tauri.app/security/capabilities/).
  Registered commands otherwise default to all webviews. Check caller, active
  profile, workspace, operation, resource and bounds inside Rust too.
  Remove unused plugins. Diff the generated permission set and registered
  commands in tests. Test prototype freezing with the actual UI.
- Keep [typed contracts](../../shared/platform/ipc/contracts) as the TypeScript
  boundary. Replace identity casts and legacy token, path and SQL contracts.
  Pair named commands with strict Serde and Zod request and response parsers.
  Validate the command list, version, enums, optional fields, malformed inputs
  and both directions of shared fixtures. Refuse mismatched contracts with
  recovery. Errors carry a stable code, retry classification, safe parameters
  and correlation ID. Translate at display. No raw engine errors or stack dumps.
- Use [invoke and channels](https://v2.tauri.app/develop/calling-rust/) for
  bounded requests and ordered progress. Examples include session status,
  begin sign-in, sign out, read, submit, resolve, analyze approved relations,
  consume result page, import chosen file, save export and cancel job.
  Use [binary responses](https://v2.tauri.app/reference/javascript/api/namespacecore/)
  for Arrow pages and file ranges. Pull the next bounded block on demand.
  Cap outstanding jobs and bytes per client. Cancel on AbortSignal, window
  loss or profile change. Ignore late messages by session generation.
- Handles are random, short-lived references to native state, scoped by
  operation, caller, profile and generation. A path, table name, URL or
  user ID from JavaScript never grants access. Treat the renderer as able
  to invoke every granted action. High-impact actions need native confirmation
  or fresh server approval. A compromised UI can see data already displayed.
- Freeze [useHttpsScheme](https://v2.tauri.app/reference/config/) on Windows
  at `true` from the first build. Test secure context, subtle crypto, browser
  storage and WebGPU. The [protocol mapping](https://github.com/tauri-apps/tauri/blob/tauri-v2.11.5/crates/tauri/scripts/core.js)
  gives Windows `https://tauri.localhost`, `https://ipc.localhost` and
  `https://<resource>.localhost`. Mac uses `tauri://localhost`, `ipc:`
  and `<resource>://localhost`. Allow only the exact origins needed per OS.
- Enable [Tauri CSP](https://v2.tauri.app/security/csp/) explicitly. Default
  deny. Start with scripts, workers, fonts and styles from self, images from
  self and bounded data/blob previews, connections only to self and IPC.
  Deny script attributes, objects, child frames, framing the app, forms and
  base URL changes. Use a response header for `frame-ancestors`. Keep Tauri's
  hashes and nonces. Pass the style nonce to Mantine's `getStyleNonce`.
  Test Puck, grid, MapLibre and charts. Scope any necessary inline style
  allowance to `style-src-attr`. No general eval, blob scripts, remote
  scripts or wildcard origins. Package workers locally. Permit WASM
  compilation only in worker response policies where tested. Verify the
  delivered policies in both engines. Separate development and test inputs.
- Register purpose-specific local resources only. Check caller view, method,
  exact resource ID, grant, generation, bounds and response type. Require
  the app origin for private reads. Reject missing or opaque origins and
  wildcard CORS. A scheme or window label alone cannot distinguish a child
  frame. Use command responses if the platform cannot identify the caller.
  The public fixed plugin bootstrap below serves no private data.

## Identity, browser returns and cloud access

### Sign in once, open the same profile offline

Use [Supabase OAuth 2.1 Server](https://supabase.com/docs/guides/auth/oauth-server/getting-started)
with one preregistered public desktop client per environment, client
authentication method `none`, dynamic registration off and a first-party
consent page. It supports [authorization code with PKCE and refresh](https://supabase.com/docs/guides/auth/oauth-server/oauth-flows).
This is a beta dependency. Prove it against the pinned local Auth version
before building all the clients. The ordinary web password sign-in creates
a browser session. It does not issue a code redeemable by a different device.

```text
Rust                 System browser             Avandar web / Supabase Auth
  |-- open authorize with state, S256 challenge ------------>|
  |                    |<-- login, captcha, account consent --|
  |                    |-- approve this client ------------->|
  |                    |-- exact HTTPS callback to relay ---->|
  |<-- wake-up only ---|                                     |
  |-- collect once with private pickup secret, check state ->|
  |-- code, verifier, client ID, same redirect ------------->|
  |<-- access and refresh tokens, checked identity ----------|
  |-- save vault record, open profile, notify React --------> UI
```

1. Rust registers a short-lived return slot with Avandar over the project
   transport. Use random state, a separate high-entropy pickup secret and
   an S256 PKCE verifier for one attempt. Bind the slot to the state and
   a digest of the pickup secret. Store private attempt values, purpose,
   environment, client and short expiry in the OS vault for cold returns. Cancel and expire superseded attempts. Open the
   fixed project authorization URL in the default browser. Never use an
   embedded password form, client secret or loopback login server.
2. At the configured authorization path, look up the authorization request
   via Supabase. Verify client and exact redirect. Let existing web login,
   sign-up, email confirmation, recovery and captcha finish there. Show
   the account and require consent. Resume a valid request or start again
   if the user switched browser or the request expired. Use a dedicated
   login and consent entry without third-party scripts except required
   captcha on login. The exact HTTPS callback is a separate server handler,
   outside the SPA. Validate state and client and store the code or denial
   briefly for that slot only. Immediately redirect to a clean no-store,
   no-referrer completion page with a fixed app link. No analytics, remote
   resources or query reflection. Verify query suppression in hosting,
   proxy, error and application logs with test markers before rollout.
   No grant, code or pickup secret in app links, argv or the app webview.
3. Configure [deep links](https://v2.tauri.app/plugin/deep-linking/) in the
   bundle. Mac needs static registration. Windows passes arguments at
   startup. Use native `get_current` and `on_open_url`, deduplicate their
   overlap, and treat both like unsolicited input. Accept only the exact
   scheme, host, path and empty parameter set for this wake-up. Rate limit
   it and poll while the browser is open so a lost launch cannot strand
   the user. Rust retrieves the result over TLS with the pickup secret.
   Reject malformed, duplicate, expired, replayed, wrong-environment and
   mismatched state. Consume once, purge on expiry and restart on uncertain
   delivery. An intercepted link gives no access. Keep PKCE even with the
   relay. Neither browser login nor the relay creates the desktop session.
4. Rust exchanges at the project's OAuth token endpoint over TLS. Verify
   identity against Auth, including issuer, audience, subject, role, project
   and desktop client identity, before opening local data. Use the access
   token for requests.
   Check the [client claim and RLS](https://supabase.com/docs/guides/auth/oauth-server/token-security)
   with real policies, Storage, RPCs and the existing Edge middleware's
   `auth.getUser`. Test refresh, logout, revocation and captcha on local
   Supabase with test keys. If incompatible, stop this integration and
   evaluate a server-issued one-use PKCE handoff with independent desktop
   sessions. Never copy a web refresh token or mint an app-specific access JWT.

Keep a small versioned credential record in macOS Keychain or Windows
Credential Manager behind the [credential port](../../apps/desktop/src-tauri/src/spike/keychain.rs).
Treat the existing backends as probes. Store the
rotating refresh token and a separate offline identity (project, immutable
subject, minimal display fields, last validated time and generation) together
to prevent torn updates. Test size limits and replacement on both OSes.
Bind both vault records and pending attempts to a random, non-roaming
installation ID stored outside caches and preserved on upgrade. Include
it in lookup and validate it on read. Windows keyring 3.6.3 uses
[enterprise persistence](https://learn.microsoft.com/en-us/windows/win32/api/wincred/ns-wincred-credentialw),
which can roam. Require a device-local backend for production. Simulate
two local roots sharing one vault and prove separate grants. Use compact
bytes within the Windows 2,560-byte limit. Never truncate an oversize reply.
Test the largest supported reply. On Mac verify a supported Keychain API,
device-only storage and identity requirements. A rebuilt ad hoc app can
prompt again. Use fake credentials and a disposable vault in routine
automation. Separately enable the ignored native tests and run install,
restart, denied access and upgrade with a stable temporary signing identity
and isolated keychain. Do not rely on a test identity for release continuity.
Keep access tokens in process memory. No fake Supabase Session in React.
Expose just identity, status and changes. Route guards wait for initial status.

| Event | Native action |
| --- | --- |
| First start, missing credentials or explicit sign-out | Require online sign-in. A row in SQLite cannot unlock a profile. |
| Vault locked, denied or corrupt | Remain locked, explain and retry. Never silently reset or open another profile. |
| Valid vault record, no network | Open the same local profile under the OS login. Show offline status and last verification. Identity persists until sign-out or confirmed invalidation. The offline layer determines available grants and expiry. A disconnected computer cannot learn new revocations. |
| Online or reconnecting | Pause sends and revalidate session and access first. Serialize refresh across requests, timers and resume. Persist the rotated record before announcing online. On storage failure hold the new record in memory for retry, suspend remote work and warn. If a crash loses it, reauthenticate the same subject without deleting data. |
| Timeout, proxy, TLS failure, throttling or server error | Keep local state. Distinguish unreachable, blocked and retryable service failures. Never turn a transport failure into logout. |
| Confirmed invalid session or revoked access | Lock immediately. Invalidate the affected credentials or grants. Distinguish reauthentication from confirmed data access loss, which triggers the companion purge. A resource denial alone is not a session failure. |
| Sign out, online or offline | Fence the generation first. Persist a signed-out marker before clearing the vault, cancel work, close profile and purge in-memory state, temporary files and webview caches. Retry incomplete deletion before reopening. Revoke the desktop grant when reachable. Offline sign-out is local only. |

One native owner handles [token rotation](https://supabase.com/docs/guides/auth/sessions).
Never rely on a reuse grace period. A stale refresh cannot restore a signed-out
session. Protect local-only work on switch or logout. Explain what remains
on disk, require confirmation for removal and allow later same-subject recovery.
Browser logout is separate. Clear secrets from memory on lock. A revoked
session's [access JWT may still work until expiry](https://supabase.com/docs/guides/auth/signout).
Check active authorization on the server for high-impact actions. Test
account A, B, then A, including queued work,
public snapshots, cached drafts and outstanding streams.

### One project transport

Reuse parsers and the typed route map. Shared clients submit operation IDs
and typed inputs. Resolve them through the same generated catalog in Rust.
Keep the wire contracts below inside Rust.
During conversion only, a tokenless PostgREST builder may translate
reviewed legacy calls to allowlisted descriptors with typed fields. Rust
matches them to known operations. No URL, free-form filter or auth client.
Keep a shrinking inventory of these online-only calls. Reject a legacy
write once its binding exists and remove this adapter before launch.
Rust injects the configured publishable key and the current user's bearer only for
authenticated operations. No service role.
The gateway is the sole desktop path to Supabase, including public objects.

| Contract | Details that must survive the boundary |
| --- | --- |
| Data API and RPC | Explicit relation or procedure IDs, operation and schema, constrained filters, embeds, paging, counts, conditional updates, ordering, return preferences, single and maybe-single results. Preserve status, safe error codes and content ranges. A zero-row conditional save is meaningful. |
| Functions | Known route templates, methods, encoded parameters, JSON once, raw CSV, bytes, selected response headers, cancellation and streamed chat frames. Preserve non-2xx classification. |
| Storage | Derive bucket and object keys from approved resources. Support private, public and snapshot objects, list, range, upload, resumable transfer and deletion. Rust keeps signed URLs and validates resumable locations. Transfer directly between disk and network. |
| Auth and secret-bearing endpoints | Private to native services. Never expose session, Google or support tokens, signed URLs or a generic route to obtain them. Consent-bound chat requests consume the matching approval inside the transport. |

Generate an allowlist from the operation catalog and typed routes, reviewed
per method, permitted columns, body, response fields and audience. Exclude
credential tables and secret-returning endpoints from the public contract.
Check decoded path segments and limits. Deny caller credentials, host overrides, unknown routes, arbitrary
headers and cross-origin redirects. Keep independent anonymous and signed-in
contexts. Preserve RLS. Use deadlines, bounded streams, system trust and
proxy configuration. Verify private roots and proxy discovery on both OSes
with a local fixture. The trial reqwest flags alone prove neither. Refresh once
on an authentication failure. Replay only safe reads or explicitly idempotent
operations. Return an uncertain outcome for interrupted writes. No Realtime
socket is required by the current clients.

### Other browser journeys

Use the same state validation with purpose, account and workspace bound to
each pending action. A return is a wake-up signal. Re-read the result
through the project transport. Keep polling or offer Refresh if the link
is lost. Crossing accounts requires an explicit switch.

- Google authorization and the Picker run together on the HTTPS web origin.
  Keep Google credentials there and on the server. Return an opaque selection
  reference bound to this attempt, then list tabs and acquire the selected
  one through the Sheets routes. Require a server-issued one-use state
  bound to the authenticated account, workspace, action and fixed return
  origin. Test rejected cross-account returns and prove provider secrets
  stay outside desktop operations before enabling the integration. Refresh
  by dataset ID. Preserve cancellation and reconnect.
- Open checkout and the customer portal in the browser. Derive success URLs
  from the configured web origin. Wait for authoritative subscription state,
  including delayed webhooks. Handle cancellation and duplicate returns.
- Invites, account confirmation, password and email changes finish in the
  browser. Refresh membership or identity on return. Route rejected, expired
  and wrong-account links to explicit recovery. An offline operation that
  needs a provider cannot report that provider's success.

## Native storage and the offline contract

Use the OS application-local data directory under a stable bundle identity.
Separate development, automation, signed trial and public installs by
identifier, scheme, vault namespace, data root and update channel. Partition
private data by project and immutable user ID, then workspace. Scope public
snapshots separately by audience, dashboard, bucket and revision. One profile
opens at a time. Check the profile and generation again at commit or delivery.

Do not assume OS directory names are distinct. On Windows, Tauri 2.11.5's
cache, local data and default WebView2 roots can coincide. Reserve separate
children for profiles, temporary data, update recovery and webview stores.
Never recursively clear the parent. On lock or principal change, destroy
the old view and JS heap. Use a fresh ephemeral Mac store or independent
store identifier, and an explicit new Windows data directory. Wry 0.55.1
returns before browsing-data cleanup completes. Record pending removal
outside the old store, wait for [WebView2 processes to exit](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/user-data-folder),
verify deletion and retry failures at startup. Do not reuse retired stores.
Test immediate A to B switch and crash during cleanup.

Separate channels also need distinct product and executable names, install
paths, shortcuts, uninstall keys, single-instance identities, public clients
and exact HTTPS callbacks mapped to fixed app schemes. Tauri's Windows
[installer](https://github.com/tauri-apps/tauri/blob/tauri-cli-v2.11.4/crates/tauri-bundler/src/bundle/windows/nsis/installer.nsi)
uses the product name in registration. Its stock erase option can delete
the whole data root without checking profiles or credentials. Omit it.
Uninstall preserves local work by default. Provide the dedicated removal
flow before uninstall. Test coexisting trial and stable installs, updating
one while editing in the other, cold returns and independent removal.

Keep owner-only permissions and Windows ACLs on data, staging, backups,
spill and logs. Exclude profiles and caches from automatic OS backup,
indexing and roaming where supported. Explain this before local-only use.
Offer deliberate exports that the user can protect independently.
The roadmap relies on OS disk protection. SQLite, Parquet and drafts have no additional application
encryption. A person or administrator with filesystem access can read them
even after logout. State that plainly before local storage is enabled.
Do not imply protection on a shared OS login. Credentials stay in the vault.
Explain exposure to backup and restore tools. Show disk protection as
unknown unless verified. Describe what an app purge cannot remove from
external backups or exports.
Never include data files, secrets or raw dumps in diagnostic archives.
Keep SQLite temporary tables in memory within limits. Direct DuckDB spill,
conversion and recovery work into private per-job directories. Reap unused
scratch space after lock, crash and restart. Never confuse it with staging
for a resumable or uncommitted operation.

### Services offered to the offline layer

These are in-process Rust ports. Only the operations in the
[companion contract](2026-12-26-offline-first-architecture-design.md#what-the-desktop-shell-must-supply)
cross into the window, alongside native UI actions such as sign-in.

| Service | Contract and guarantee |
| --- | --- |
| Profile | Active project, subject, generation, workspace scope, effective access supplied by the offline layer, and a way to fence and invalidate work on change. No refresh token or arbitrary selection of another profile. |
| Relational storage | Open a locked profile, configure its connection and host one bounded Rust worker. Supply consistent backup, restore and durability primitives. Only the offline crate's SQLite adapter runs migrations and owns reads, transactions and commits. |
| Files | Stage, append or resume at checked offsets, inspect length and digest, flush, publish a complete immutable revision, read ranges, pin, release and remove when unreferenced. Report quota, free space, missing content and interruption. |
| Network | Typed project requests, streaming upload/download by handle, request IDs, cancellation, retry hints, auth and reachability changes. Distinguish failure before send from unknown completion. |
| Clock | UTC, sleep-inclusive elapsed time, a boot identifier and clock-change events. The offline core decides validity. |
| Lifecycle | Ready after profile open and migration, foreground, resume, network hints, authoritative request results, sign-out, pre-close and pre-update drain with a deadline. Rescan persistent work on next start. No guarantee of background time after exit. |
| Diagnostics | Versioned local schema and protocol, safe error codes, storage pressure and recovery export independent of the main webview. |

Use the companion's `@avandar/sync` operations and portable Rust core.
That core owns schema content, migration order, metadata and the only
writer. The shell waits for it to finish opening. The window cannot send
SQLite SQL, a batch of row edits or a transaction handle. Expose typed read,
submit, status, list, resolve and refresh commands plus file and analysis
operations. Pass manual refresh and measured reachability to that core.
The shell renders persistent status, accessible details, conflict comparison,
permission locks, sign-out warnings and a native menu entry using the core's
structured state and actions. Clear mounted editors on lock. On
confirmed loss, honor its purge before reopening, including derived results
and retained backups. Ordinary sign-out keeps work locked only by choice.
Keep operation ordering, grants and their expiry, replication, conflicts,
pending effects and the meaning of status in the companion design. Its shared clients
use these services. There is no second desktop snapshot or retry engine.
Wire first sign-in to its initial population contract. Until ready, an empty
table means **unavailable**, never a successful empty workspace.

### SQLite, files and recovery

- One blocking worker owns each open SQLite connection. Use a single
  writer per profile, WAL on local disk, [synchronous FULL](https://www.sqlite.org/pragma.html#pragma_synchronous)
  verified on every writer, Mac fullfsync where supported and bounded waits.
  No transaction held open by an IPC caller between messages. Pass typed
  operations with bound values and native catalog-checked identifiers.
  Restrict local control tables and migrations to their owners. Never expose
  arbitrary SQLite SQL, extension loading, attach or a filesystem path.
- Start from [one generated baseline](../../apps/desktop/migrations/README.md).
  It preserves keys but omits RLS, triggers, foreign keys, checks and some
  defaults. It cannot authorize writes. Check codecs for null, booleans,
  decimal, large integers, dates, UTC timestamps, arrays and JSON against
  the shared parsers. Keep local-only tables versioned beside the mirror.
- Before launch record the content hash, independent of filename. Rebuild
  only disposable development profiles on mismatch, using a new directory
  and atomic selection after validation. Never reset signed trials, unknown
  profiles or profiles with irreplaceable work. Isolate trial data, warn
  against real local-only work there and offer export. No Electrobun migration.
  Pin the baseline and local format across signed trial versions. Reject
  any changed hash without a tested forward transition. Prove both the
  rejection and N to N+1 with unchanged schema before real signing.
  Stable uses its own profile. Keep the last trial available for authorized
  export and explain that stable cannot automatically open trial work.
- Prepare and rehearse the freeze before shipping. At launch freeze the
  baseline and its source revision. From then on require one reviewed SQLite
  change or explicit no-impact record per new Postgres migration. No historic
  replay. Generate what is safe and stop on ambiguity. Compare fresh and
  upgraded shapes and fixture data, including local metadata. Keep servers
  compatible with older clients through additive changes and a negotiated
  version floor. A newer schema opens only in recovery on an older binary.
- For the companion's upgrade procedure, the host checks space, drains
  work and takes a consistent SQLite backup including committed WAL state,
  plus a manifest pinning referenced files. Wait for the adapter's
  checksummed migration result. Validate integrity and references before
  switching. Fault-test
  each boundary, including multi-version jumps. Retain the prior generation
  through a successful open. Never restore over later edits.
- For the companion's [file protocol](2026-12-26-offline-first-architecture-design.md#files-and-analytical-data),
  write to a private same-volume staging file, verify size, format and
  digest, flush, then publish under
  an immutable generated ID. Sync the containing directory on Unix. On
  Windows require a tested write-through publication primitive, including
  for generation selectors. Rename alone proves no power-loss guarantee.
  Signal durable publication to the adapter. The adapter acknowledges
  success only after its SQLite reference commit. Retain old bytes until
  then and while any reader, backup, draft or pending work needs them. Reconcile references against verified staging
  and earlier revisions **before** orphan cleanup. Inject lost rename, lost
  commit, abrupt process death and machine reset separately. Report missing
  bytes rather than silently serving an older revision. State any residual
  power-loss risk where a device cannot guarantee flushes.
- Show space by category. Reserve headroom for writes and rollback. Evict
  only reproducible, unpinned data. On damage, stop writes, preserve originals
  and side files, validate backups, and offer a readable rescue export of
  recoverable work. Report gaps. No repair can guarantee recovery of destroyed
  bytes. Separate cache cleanup, logout, uninstall and confirmed removal of
  all local profiles, browser stores and vault entries. Report partial failure.

## Native analytics, files and maps

### Keep one query path

```text
Explorer / dashboard / case / map / agent / publishing / plugin
                |
  WorkspaceQuerySession or PublicQuerySession
                |
  QETL policy, SQL analysis, relation plan and dataset leases
       |                                 |
  RelationCachePort                 source wrappers
  metadata + file handles <---- native acquisition and import
       |                                 |
       +------ approved relation handles-+
                        |
     native DuckDB job -> bounded Arrow pages -> existing QueryResult
```

Keep [QETL](../architecture/qetl-architecture.md) in TypeScript. Preserve
membership checks, public snapshot allowlists, sorted dataset leases, view
ownership and invalidation. Keep the distinction between stored bytes and
views after renames, type conversions and dictionary replacements. Preserve
`ava_raw_`, `ava_rows_`, deterministic file row numbers, projection keys,
definition tokens, column coverage and live-source freshness. Show stale
age when offline. A public snapshot must never reuse a private table by ID.
Drop transient catalog state on access or profile change, including renderer
reload. Reauthorize every relation and page delivery.

Introduce a native-backed relation payload beside the web Blob in cache and
wrapper contracts. Move preview, projection, part merge, schema inspection,
counts, pages, raw and structured reads, derived views, invalidation and
Parquet export behind the real facade. Move browser-only connection work
behind named operations. No page-at-a-time IPC loop for a whole-dataset
copy. Preserve Arrow field metadata, lossless integer and decimal encodings,
UTC and date boundaries, binary, nested values and nulls through the existing
[conversion layer](../../src/clients/DuckDbClient/duckDbArrowResults/duckDbArrowResults.ts).

**SQL is an input language.** The [DuckDB security guide](https://duckdb.org/docs/stable/operations_manual/securing_duckdb/overview)
treats SQL like code. Settings and a TypeScript analyzer alone do not
isolate untrusted queries. Explorer, saved dashboards, plugin expressions
and model output use the same read path. Run DuckDB in a bounded, confined
native helper. This is the single analytics backend. The shell holds the
leases and verifies the job and every page. It never passes credentials,
environment secrets, a project connection or profile access into that process.

- Prove [a sandboxed XPC service](https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/CreatingXPCServices.html)
  on Mac and [AppContainer](https://learn.microsoft.com/en-us/windows/win32/secauthz/appcontainer-isolation)
  on Windows. Use audited bindings. Give it read access to just the leased
  immutable inputs, private bounded scratch space and no network or vault.
  Use brokered read-only handles or range reads where path grants are
  impractical. Recycle it when the authorized set changes. Kill on deadline
  or lock. Exercise teardown, crash, stale handles and access denial.
- Scan Parquet in place. Set exact `allowed_paths` where needed before
  disabling external access. Never grant a whole workspace directory.
  Disable automatic install and load, unsigned and community extensions.
  Load only packaged capabilities at startup and lock settings. Bound
  memory, threads, spill, output and queue depth. Interrupt on cancellation.
  Use separate jobs for typed imports and exports with host-chosen handles.
- Keep planning in QETL. Validate a single read natively against the pinned
  parser before execution. Prototype [SELECT serialization](https://duckdb.org/docs/stable/data/json/sql_to_and_from_json)
  and check nested scopes, allowed relations and functions, including table
  functions. Deny dynamic SQL, external readers, mutation, configuration
  and extension commands. Spatial includes [GDAL readers](https://duckdb.org/docs/stable/core_extensions/spatial/functions)
  the product does not need. Exclude them from the build where practical
  and always from the allowed API. A statement type check alone cannot
  distinguish those reads. Test the full editor corpus and surface unsupported
  syntax before saving. Recheck the parsed representation on every upgrade.

Prove both isolation and queries larger than available memory early. If
confinement or safe native bindings fail on a target, keep untrusted input
out of the host. Evaluate a packaged WASM backend against the same tests
before claiming parity. A separate thread is insufficient.

### Which DuckDB extensions ship

The [trial manifest](../../apps/desktop/src-tauri/Cargo.toml) pins Rust
DuckDB 1.4.1 with bundled Parquet. The web package and Node test engine
have independent versions. Inspect the actual engine version and
`duckdb_extensions()` in each packaged build with a clean home, network
blocked, automatic extension installation and loading off.

| Capability | Evidence | Native decision |
| --- | --- | --- |
| Core and `core_functions` | Filtering, joins, aggregation, ranges, CSV sniff/read and copy | Keep core defaults. Normalize supported CSV encodings before reads. |
| `parquet` | [Required at startup](../../src/clients/DuckDbClient/makeDuckDbConnectionManager.ts), all dataset reads and writes | Link in, including codecs. |
| `json` | [Map features](../../src/clients/maps/MapLayerSpatialQuery/FeatureSourceSqlHelpers/FeatureSourceSqlHelpers.ts) use `json_each`, extraction and construction | Link in even though there is no explicit web LOAD. |
| `icu` | [Zoned period buckets](../../src/clients/qetl/QueryMediator/conceptRelation/buildBucketedListValueSql/buildBucketedListValueSql.ts) use `timezone('UTC', ...)` on TIMESTAMPTZ | Include [time zone support](https://duckdb.org/docs/stable/extensions/icu). Test month boundaries, DST and non-UTC hosts. |
| `spatial` | Geometry parsing, transformations, boundary joins, buffers, grid and point aggregation, distances, areas and GeoJSON | Link in. Include projection resources and verify transforms offline. |
| `excel` | [Web workbook loading](../../src/clients/DuckDbClient/duckDbXlsxLoad.ts) uses `read_xlsx` on demand | Prefer calamine for native import. Compare against a linked Excel build if parity or memory fails. No runtime install. |
| Other extensions | Connectors fetch through server routes or catalog acquisition. SQLite has its own driver. | No app dependency on `httpfs`, database scanners, `fts`, shell autocomplete or arbitrary community modules. Do not promise arbitrary extension SQL. Fail tests on a new undeclared dependency. |

### Why the Mac refuses spatial

The [hardened runtime enables library validation](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.security.cs.disable-library-validation)
by default. The Mac loader accepts Apple code or code signed by the app's
team. A DuckDB extension is native code loaded into the process. DuckDB
checks its own [512-byte footer](https://github.com/duckdb/duckdb/blob/v1.4.1/src/include/duckdb/main/extension.hpp)
and [signature at the end of the file](https://github.com/duckdb/duckdb/blob/v1.4.1/src/main/extension/extension_load.cpp).
That signature does not supply an Apple Team ID. Appending an Apple
signature or changing signed bytes can also break DuckDB's format.

**Reproduced on arm64 macOS 26.3.1.** A temporary copy of the 1.3.2 CLI
loaded the cached spatial file and returned `POINT (1 2)`. After ad hoc
signing that same CLI with `--options runtime`, the same query failed at
`dlopen` with different Team IDs. The cached 1.3.2, 1.4.4 and 1.5.5 extensions
were Mach-O libraries with linker ad hoc signatures. Ordinary ad hoc
re-signing of each copy failed strict validation. See also the
[upstream packaging issue](https://github.com/duckdb/duckdb/issues/16926).
This verifies the mechanism and those samples. It does not prove every
future format fails or that a Developer ID build has passed.

The 1.5.5 arm64 sample has 534 bytes beyond its Mach-O signature region.
That matches DuckDB's [packaging source](https://github.com/duckdb/duckdb/blob/v1.5.5/scripts/append_metadata.cmake),
which adds framing around the 512-byte footer. Strict Apple validation
of the supplied file failed independently here. A separate local experiment
reported successful transforms, intersection and buffer calculations from
a repackaged copy with DuckDB signature enforcement off. That proves
functional compatibility only. It does not establish valid signatures on
the loaded bytes, hardened real-team loading or notarized distribution.

Reject repackaging into a writable data directory with
`allow_unsigned_extensions`. [DuckDB's setting](https://duckdb.org/docs/lts/operations_manual/securing_duckdb/securing_extensions)
relaxes verification for the entire instance. It is not scoped to spatial.
Native modules run with process privileges. Queries can come from people,
saved content, models and plugins. An error in one query guard must not turn
into permission to load unverified code. An allowlist, a hash checked at
install time or disabled auto-install cannot substitute for that guarantee.
Keep both signature systems intact. D10 is open.

| Option | Consequence |
| --- | --- |
| **D10 recommendation. Link required extensions into DuckDB at build time.** | One fixed capability set on all targets, no loader exception. More native build time, size and dependency maintenance. |
| Build a normal same-team DuckDB library with those extensions built in | Useful if final static linkage is difficult. Bundle and sign this ordinary library inside the app, resolve it privately and test its dependencies. Real Team ID validation waits for certificates. |
| Bundle upstream extension files, re-sign or disable library validation | The files still have two signature requirements. Disabling validation weakens the whole process and triggers extra Gatekeeper checks. Reject. |
| Packaged WASM GIS fallback | No native loader issue. Must package compatible WASM extensions offline and prove memory, CSP, data transfer and query parity. A second engine is a last resort subject to D10. |
| Fetch extensions or run maps on a server | Fails fresh offline use and opens a runtime supply path. Reject. |

Start with a clean-build proof before committing to the query backend.
Pin compatible DuckDB, [spatial](https://github.com/duckdb/duckdb-spatial),
Rust bindings and transitive sources by version and digest. Use DuckDB's
[extension build](https://duckdb.org/docs/current/dev/building/building_extensions)
for the chosen version and verify **linkage** in the final executable. Do not
copy 2.x build defaults into the 1.x trial. Replace the bundled Cargo feature
set with [external linkage](https://docs.rs/crate/duckdb/1.4.1/source/README.md)
to this private build (`DUCKDB_LIB_DIR`, matching headers and static link
mode where applicable). Include dependent archives and C++ runtime. Reject
a second DuckDB or system fallback. Audit licences, notices and redistribution
for the actual GEOS, PROJ, GDAL and data dependencies. Test both architectures,
deployment targets, missing grids, package size and cold build disk usage.

Record a separate result per target. Prefer static linkage on both Macs
so the hardened proof can run without a Team ID. Windows first meets the
MSVC build in T33. If static linkage fails there, try a matching DuckDB-
signed upstream spatial file packaged read-only with the helper, retaining
signature enforcement. Prove host ABI, startup load, locked settings and
offline behavior. Check enterprise code policy too. The last fallback
bundles one pinned WASM worker, engine and matching spatial, Parquet, JSON
and ICU payloads. Resolve every URL locally. Disable CDN fallback. Repeat
large-file, CSP, projection, memory and result tests before accepting it.

### Import, save and map rendering

- Use native open, save, reveal and file-drop handlers. Return display names
  and scoped handles only. Capture drops in Rust, never broadcast path events.
  [Windows native drop replaces HTML5 drop](https://v2.tauri.app/reference/config/).
  Test editor and grid rearrangement alongside file drops. Use pointer-based
  reordering if needed. Revalidate the selected file identity at use, reject
  unexpected links, reparse points and device paths, stage privately, and
  handle locks, cloud placeholders, Unicode, long names and changed sources.
- Carry previews, multiple files, replacement, header and delimiter choices,
  type edits, late mixed values, empty rows and cancellations through the
  same job that writes Parquet. Compare calamine on both Excel date systems,
  formulas with cached results, sheet names and skipped title rows. Limit
  decompressed sizes, rows, sheets and memory before parsing. Reject unsupported
  legacy workbooks clearly. Keep the bundled PDF.js worker and table selection
  UI, give it bounded reads, and send extracted rows to native conversion.
  Preserve page choices, fingerprint and a local PDF for re-extraction.
- The web [original retention path](../../src/views/DataManagerApp/DataImportView/DatasetImportForm/useSaveDataset/startOriginalFileUploadIfNeeded/startOriginalFileUploadIfNeeded.ts)
  can upload a retained original when cloud storage is selected. Follow the
  desktop roadmap's stricter default. Keep new originals local and explain
  that another device can get the permitted Parquet but may need the source
  again. Respect existing authorized downloads and deletion controls. Never
  upload local-only bytes, including via publish, chat or diagnostics.
- One save service replaces anchor downloads, library saves and implicit
  browser printing. Sanitize suggested names, ask before overwrite, write a
  sibling temporary file, flush and replace atomically or keep the old file.
  Never treat cancellation as failure. Stream large exports. Keep rendering
  and PDF composition shared. Test fonts, clipping, pages and map attribution.
- Use MapLibre with packaged workers, icons, glyphs and the existing
  [plain style](../../src/views/GisApp/basemap/BasemapStyle.ts). For online
  OpenFreeMap and CARTO, validate dependent styles, sprites, tiles and fonts.
  Serve through a bounded resource adapter. For a custom raster template,
  require local user approval of origin and attribution per device. A
  shared map cannot grant it. Accept only validated template variables
  and public HTTPS. Resolve and pin an approved public address for each
  connection, checking IPv4 and IPv6 while preserving hostname and TLS
  verification. Refuse redirects and credentials. If a proxy prevents
  these checks, disable the custom source. Limit bytes, content types,
  decoded dimensions and request rates. Check each dependent resource.
  Apply the same destination rules to third-party catalog acquisition.
  Never broaden the renderer policy for arbitrary tiles. Explain an
  unavailable background. Keep stored layers, boundaries, editing and PDF
  export usable without it. No region downloads without provider rights.
  Test WebGL failure and provide a table or existing snapshot when unavailable.
- Guard editor-only displacement material separately. A viewer gets only
  the permitted representation. If required masking, suppression, displacement
  or a safe snapshot is unavailable, block that layer and export. Never show
  raw coordinates as a fallback. Preserve the [address key and allowance rules](../architecture/geocoding-architecture.md).
  Distinguish existing place search and cached locations from features
  still under construction. Live lookup and authoritative usage need a server.

## Offline AI

Keep [the existing runtime](../../src/stores/OfflineChatEngineStore/createLocalModelRuntime/createWebLlmModelRuntime.ts),
its model IDs, context limits, structured outputs, streaming and offline
tools. The desktop-specific agent is later work. Check secure context,
WebGPU adapter, device, limits, shader features, memory and a real warm-up.
[Safari 26 added WebGPU](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/).
That alone says nothing about the packaged view or a particular GPU. Assume
no offline AI on macOS 15. Keep the rest of the product usable. Show the
reason, allow retry, handle device loss and unload on profile change. Never
send a failed local turn to a hosted model without a deliberate choice.

Download only selected model assets after a space and size check. Pin
config, tokenizer, tensor index, shards and matching model-library WASM
by digest in a reviewed manifest. Ship the executable WASM with the
app. Prove WebLLM and PDF.js workers with their own response policies.
If a GPU requires main-thread execution, revisit that narrow WASM policy
before enabling AI on that target. Stage and verify downloads natively, resume only against the
same revision and publish complete sets. Offer deletion and reclaim both
native and browser copies. No credentials on model hosts.

Prove this before promising offline readiness. WebLLM 0.2.84 resolves
model URLs under `resolve/main/`, fetches its library separately and uses
browser cache APIs. Point a desktop AppConfig at a read-only local resource
protocol mapping exact asset IDs. Test URL normalization, origin policy,
MIME, ranges, cache behavior and WASM compilation in both webviews. Keep
any browser copy disposable. If the cache backend cannot read that protocol,
adapt the asset loader at the runtime boundary. Never add a general file
server or relax script policy. Acceptance requires a full real-model turn,
query, chart and save after restart with no internet and cleared web storage.
Run deterministic model fixtures elsewhere. Record real GPU and 16 GB
performance separately.

Hosted chat uses the project transport. Keep the existing consent and
audit contract. Rust checks outgoing data against the policy, shows the
workspace, destination, sensitivity and exact proposed disclosure for
native confirmation when required and binds approval to the session,
operation and immutable payload. Never trust a renderer approval flag.
A changed payload or session requires fresh approval. Require server
verification on every applicable send, including agent streams and tool
results. Test refusal, expiry and duplicate delivery. No signer command.

## Marketplace plugins

Today [bundled plugins](../plugin-authoring.md) are validated by the Vite
build and loaded as trusted lazy chunks. The [list](../../plugins/bundled.yaml)
contains epidemiology and Mozambique. Package their locales, styles and
data. Installation enables features per workspace. Test disabled and
missing charts, saved charts without an active install, permission reviews,
slot bindings, derived columns, aggregate-only hosted tools, and content
import, retry, attribution and uninstall. Keep imported datasets unless
deletion is separately authorized.

The [ecosystem proposal](2026-11-06-plugin-ecosystem-design.md) describes a
future registry and `.ava` archive. Those are not today's distribution path.
**No native rebuild is needed for a new plugin using an existing SDK.**
A new native primitive, new host UI component or unsupported SDK version
can require a product update. There is no marketplace for arbitrary DuckDB
binaries, Tauri plugins or native libraries.

```text
Registry / file -> verify and stage -> immutable native bundle cache
                                           |
                                  approved manifest + bytes
                                           v
Host SDK broker <--- one MessagePort ---> opaque iframe, fixed bootstrap
      |                                           |
roles, grants, quotas, local UI             dedicated blob Worker
      |                                     plugin JS, optional WASM
approved service calls only                 no DOM or direct network
```

1. Check entitlement, installation, manifest schema, SDK range, immutable
   version and Ed25519 registry signature over canonical file hashes.
   Pin the registry identity and root in trusted configuration. Authenticate
   key changes and revocations with that root. Persist the latest signed
   policy and reject rollback. Stop revoked or expired installations,
   including cached versions. Offline use cannot detect fresh revocations.
   Reject duplicate or escaping paths, symlinks, extra files, native
   payloads and archive
   expansion beyond limits. For permitted unverified file installs show
   provenance and require approval. Keep them sandboxed. Pin digest and grants
   per workspace, verify cached bytes on reuse, renew approval for expanded
   grants or slots, switch versions atomically and retain rollback. Offline
   availability needs verified bytes and still-valid local grants.
2. **Open product choice.** The ecosystem gives registry-designated trusted
   code in-process React slots. Matching that tier would give downloaded
   code every power of the main window after a registry trust check. It
   would need a separate read-only module origin for verified trusted
   packages. Recommend a worker entry for every downloaded executable,
   including trusted packages, and keep raw React slots for bundled code.
   A trusted plugin with only a React entry would require a worker build
   or a product release. Reviewed server functions still run on the server
   through authorized routes. Parse content-only packages as typed data.
   Reject executable or active markup and pass their files through the same
   import, query, URL, permission and resource limits as user content.
3. Serve one fixed bootstrap HTML document from a dedicated
   [custom scheme handler](https://docs.rs/tauri/latest/tauri/struct.Builder.html#method.register_uri_scheme_protocol).
   No asset lookup, fallback route, reflected input, storage or IPC rights.
   Tauri [applies the app policy to bundled HTML](https://v2.tauri.app/reference/config/).
   A second meta policy cannot relax it for a blob worker. Keep app CSP
   injection intact and allow only this separate origin in host `frame-src`.
   Open a hidden `sandbox="allow-scripts"` iframe. Deny same-origin, top
   navigation, forms, downloads and popups. Return a CSP **header** with
   `sandbox allow-scripts`, `default-src 'none'`, the exact hash of one
   fixed inline bootstrap in `script-src`, `connect-src 'none'`,
   `worker-src blob:`, `frame-src 'none'`, `base-uri 'none'` and
   `form-action 'none'`. No external script or Tauri IPC origins. Construct
   a [blob worker](https://developer.mozilla.org/en-US/docs/Web/API/Worker/Worker)
   from verified self-contained bytes sent over the port. Blob workers
   [inherit the creator's policy](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers).
   Prove JS first and test an additional sandbox-only `'wasm-unsafe-eval'`
   permission for the WASM fixture. Keep the host script policy unchanged.
4. Bind the port to the expected frame instance, one-use handshake,
   installation and generation. An opaque origin string alone cannot identify
   a sender. Validate messages, render a restricted Remote DOM catalog,
   sanitize props and URLs, and intersect declared, approved and current
   user access at every call. Keep query handles scoped to the invocation.
   No raw SQL, paths, tokens, direct network or secret access. Bound data,
   concurrency and time. Terminate idle or stuck workers and revoke ports
   on disable, access loss, navigation, update or logout.

Test the ecosystem's `CustomFrame` separately. Use a visible isolated
frame with its own exact bootstrap, typed drawing messages and theme
values. Do not give downloaded code the main DOM. Leave arbitrary DOM
drawing unsupported until its own confinement proof passes. A plugin
can run packaged WASM calculations over permitted Arrow buffers if that
proof passes, subject to worker memory and time limits. A genuine new
native capability still requires a reviewed, signed app or helper update.

**Blocking proof for downloaded code.** Test on the development Mac at T13
and include macOS 15 and WebView2 at T33. Install a fixture after building
the app. Activate it, restart offline, upgrade and roll back with the
same executable hash. Demonstrate
JS and WASM startup and effective response policies. Verify the frame and
worker cannot use the native bridge (including alternate transports), app
storage, private resource protocols, direct network, unapproved UI resource
loads or stale handles. Prove a grant to the main window never grants an
action to a subframe, including for navigation and document-start scripts.
Verify cleanup after a hung worker. A CSP for the host alone is insufficient. If Tauri cannot
isolate frame permissions or the engine refuses the worker, leave downloaded
code disabled there. Do not fall back to running it in the iframe's DOM or
trusted window. Bundled plugins and validated content remain usable. The
registry, full sandbox product and file association belong to the plugin
project. Run the compatibility proof during desktop work.

## Product coverage and silent failure checks

These are release cases for the [routes](../../src/routes), embedded
surfaces and [clients](../../src/clients). For each, check online, disconnected,
offline restart and reconnect. Follow the companion design for local actions.
An operation needing another system must state what is pending or unavailable.
Never show server completion, empty results or saved status on a transport error.

| Area | What must work or have an explicit boundary |
| --- | --- |
| Sign in, registration and recovery | Redirect sign-in, register, forgot and update-password routes to one continue-in-browser screen. No password form or [captcha loader](../../src/lib/captcha/useCaptcha.tsx) runs in the window. Test browser cancellation, wrong account and cold return. |
| Home, onboarding, profile, settings | Workspace picker, create, invalid workspace, forbidden routes, roles, tags, users, owner and danger actions, language, profile and privacy. Review the desktop exclusion in [NUX](../../src/components/Nux/useNuxEligibility/useNuxEligibility.ts). Supply local progress and desktop-appropriate tours. |
| Permissions and plans | Private resources, direct and group shares, invitations, membership, app access, limits and subscription state depend on excluded rows and RPCs. Test owner-private exceptions, reduced access, expired grants and denied actions against [actual role rules](../architecture/permissions-architecture.md). |
| Data Manager | File selection and drop, preview, replace, details, local-only settings, storage controls, column casts and deletion. Test a large import, retained PDF, missing original and a locked file. |
| Connectors and catalog | File URL, Sheets, saved Postgres connections, table picker and previews, live refresh, catalog search, facets, CSV/OData samples, multipart Parquet, background jobs and cancellation. Use existing server routes for secrets and third-party work. Direct canonical URLs require a checked catalog download by listing ID. Keep a permitted last copy when offline. |
| Explorer and QETL | SQL editor, structured queries, grids, distinct values, filters, paging, charts, exports, virtual datasets and saving to dashboards. Restore tab state. Exercise the real engine with a cold cache and stale live data. |
| Dictionaries, crosswalks and ontology | Code lists, dictionary apply, conversions, crosswalk layout, mappings, export, concepts, statuses, attributes and manual or linked values. Check ordered and zoned fields after reload. |
| Case Manager | Lists, assigned cases, record forms, local drafts, mentions, reactions, revisions, feed paging and deep links. Preserve trigger-authored [activity](../architecture/case-activity-architecture.md) and access-filtered [gadgets](../architecture/gadgets.md), including missing references and tile highlights. |
| Dashboards and publishing | Editor drag, preview, autosave preconditions, publish, unpublish, QR, workspace and anonymous links, embedded maps, snapshot files and revision isolation. Test short and legacy public routes. External recipients always get HTTPS web links. Keep audience separation because [published workspace queries](../../src/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata.ts) also use PublicQuerySession. |
| GIS and places | Map save conflicts, custom and built-in backgrounds, styling, points, heat, boundaries, transformations, safe displacement, annotations, place search, layers, dashboard snapshots and offline PDF. Show partial coverage when tiles are unavailable. |
| Chat and privacy | Hosted and local turns, streaming, stop, tool use, dashboard edits, clarification, consent, history and audit export. Move [acknowledgement](../../src/components/privacy/privacy-helpers/SessionSecret.ts) handling to the native request owner. Bind approval to the exact payload, user and workspace. Clear it on switch. Never issue a generic signing command. |
| Plugins | Settings, commands, charts, data slots, installed content and hosted tools work with native data. Keep offline service limitations visible. Test the marketplace proof separately. |
| Browser integration | Build canonical links from the configured web origin, including comments, gadgets, invites, checkout and public dashboards. Open approved HTTP(S) and mail links externally on user action. Reject unsafe schemes. Keep internal navigation in the window. Test copy text/image, context menus, print and reveal. |
| Exports | CSV, Excel, text mappings, images, QR, privacy records, dashboard and map PDF. Compare saved content and rendered pages. Verify long and international names, cancel, overwrite and disk-full paths. |
| Persistence and support | Move sensitive local and session storage, including chat threads, context, drafts and explorer state, to the appropriate native lifetime. Reconcile language, flags and model selection. Test sign-out, restart, feedback, update and recovery with no browser cache. |

Make this inventory executable. Map each route, command, model, RPC,
function, storage bucket, worker, external origin and export to a fixture
or documented product boundary. Fail CI on unclassified additions and
desktop imports of web-only modules. Instrument the packaged build to fail
on unexpected networking, WASM DuckDB startup, credentials in the renderer
or browser-only durable writes. Cover the web build independently.

## Logs, crashes and support

Display a common build identity (version, commit, local changes, target and
schema) in About, diagnostics and permitted usage events. Match the web and
server build IDs. Use structured allowlisted records, bounded rotation and
retention. Omit URLs with parameters, credentials, SQL, paths, user data,
model content and raw error payloads. Plant markers and search output,
including test logs. Avoid crash dumps by default. Disable arbitrary
renderer logging and third-party traces. Bound record sizes and rates,
validate fields natively and verify file permissions.

A small local run marker and heartbeat can identify an unclean exit or
suspected hang on next boot. Distinguish sleep, forced exit and confirmed
crash where signals exist. Test renderer termination, native crash, startup
failure and hang. Record uncertainty rather than inventing a crash reason.
Keep recovery markers independent of optional analytics. Honor consent on
collection and send. On opt-out drop pending optional events. Use bounded,
profile-scoped records, original times, stable IDs and receiver deduplication
for retries. No background telemetry after logout.

[Support today](../../supabase/functions/support/SupportRoutes.ts) provides
a widget identity. Add a typed report receiver and test destination. Offer
a local report even if the main database cannot open. Preview exact details,
allow removal, save locally or send after explicit approval. Store pending
reports privately outside the damaged database, show status, allow cancel
and recheck the user before delivery. No automatic screenshot, widget script
or inbox credentials in the app. Require an authenticated submission,
server rate and size limits and a strict field schema. Reject raw file
attachments. Offer local export alone if identity cannot be established.

## Installation, updates and release evidence

| Target | Distribution | Check early |
| --- | --- | --- |
| Apple Silicon and Intel | Separate DMGs containing an app per architecture. Set [minimumSystemVersion](https://v2.tauri.app/reference/config/) and all deployment targets to 15.0. | Inspect every Mach-O, architecture, dependent library and deployment floor. Launch after copying to a writable Applications directory, including a user install. Check read-only volume behavior. |
| Windows x64 MSVC | [Per-user NSIS](https://v2.tauri.app/distribute/windows-installer/) with offline WebView2 installer. | Check install and update without elevation, absent and outdated runtime, locks, long paths, shortcuts, scheme registration, repair and removal. Account for installer size. |

Keep product identifiers stable across upgrades. Sign nested components
before the enclosing app and installer. Use isolated disposable keychains
and temporary Windows test certificates. Never change a developer's trust
store. Verify the signature and runtime flags of every owned binary,
third-party signatures where applicable, resource paths, icons and licence
notices. Exercise a hardened Mac build with library validation enabled and
no blanket exception. A test identity has no real Apple Team ID.
Check the WebView2 version and startup before replacing an existing
installation. Define the floor from exercised APIs. The stock NSIS missing
runtime path differs from its old-runtime update path, which can need a
network and elevation. Test absent, broken, old and current runtimes on a
disposable offline standard-user machine for install, repair and update.
If a supported repair cannot run, stop before replacement and show native
instructions even when no webview starts.
Use [Apple signing and notarization](https://v2.tauri.app/distribute/sign/macos/)
and [Windows signing](https://v2.tauri.app/distribute/sign/windows/) only
with real credentials at the end.

### Updating an installed app

Upgrade the trial updater and CLI together before building this path.
The pinned [updater 2.10.1](https://docs.rs/crate/tauri-plugin-updater/2.10.1/source/src/updater.rs)
buffers a download and does not verify supplied bytes in standalone install.
Use a maintained pair supporting [signed versions](https://docs.rs/tauri-plugin-updater/latest/tauri_plugin_updater/struct.Config.html)
and [restoring a verified manifest](https://docs.rs/tauri-plugin-updater/latest/tauri_plugin_updater/struct.Updater.html#method.restore_update).
Start qualification with 2.14.1 and a compatible CLI. Check the
[changelog](https://github.com/tauri-apps/plugins-workspace/blob/v2/plugins/updater/CHANGELOG.md)
and advisories at implementation. Keep the updater Rust-only, with
`requireSignedVersion` enabled and downgrades off.

1. Build with [Tauri v2 updater artifacts](https://v2.tauri.app/plugin/updater/),
   `createUpdaterArtifacts: true`, explicit `app,dmg` on Mac and `nsis`
   on Windows. The trial's targets can omit the Mac updater archive.
   For direct distribution [notarize and staple](https://developer.apple.com/documentation/xcode/packaging-mac-software-for-distribution)
   the signed app before archiving it for updates. Also submit, staple
   and validate the final signed DMG before hashing it. Require evidence
   for both deliveries. Use stand-ins before U1. Test a fresh quarantined
   download offline at U2.
2. Sign the final `.app.tar.gz` and Authenticode-signed NSIS `-setup.exe`
   with the channel's updater key and bind the app version using
   [the CLI's version option](https://v2.tauri.app/reference/cli/). Give every asset and signature a unique
   channel, version and target name. Both [Mac archives](https://github.com/tauri-apps/tauri/blob/tauri-cli-v2.11.4/crates/tauri-bundler/src/bundle/updater_bundle.rs)
   can start with the same filename. Stage both pairs together locally.
   Reject missing or duplicate names and inspect each enclosed architecture.
   Never modify signed bytes.
3. The release job assembles one manifest for `darwin-aarch64`,
   `darwin-x86_64` and `windows-x86_64` after validating one tag and commit.
   Include version, channel, key generation, target, length, digest,
   immutable GitHub Releases URL and signature contents for each asset.
   Include publication time and plain-text notes. Use
   [Tauri signer sign](https://v2.tauri.app/reference/cli/) to sign the
   exact manifest bytes under the same protected channel key. Publish
   assets first and advance the feed last. Give trial and stable separate
   HTTPS feeds, independent of GitHub's latest-release selection.
4. Check from Rust after startup or on request. Ignore offline failure.
   Treat notes as plain text. Verify the bounded manifest and its detached
   signature against the embedded key before displaying a candidate. Reject
   stale or mismatched versions, targets, channels, URLs and key generations.
   Use a maintained Minisign verifier for the manifest. Restore the target
   update from this exact authenticated JSON and compare selected fields.
   Fetch metadata and package with bounded native clients using system
   trust and proxy settings. Validate the HTTPS host at every redirect,
   including release asset hosts. Cap streamed bytes regardless of headers.
   Allow cancel and timeouts. Stage privately with owner-only permissions.
   Check length and digest, then call [verify and install](https://docs.rs/tauri-plugin-updater/latest/tauri_plugin_updater/struct.Update.html#method.verify)
   on the same bounded bytes. Budget peak memory, disk and rollback space.
   Disable auto-update if these requirements cannot be met.
5. Offer progress and cancel before install. Obtain consent and drain work.
   Preflight writable same-volume placement. Never attempt elevated
   replacement. Offer signed manual repair for a protected install.
   Keep a verified offline repair installer and instructions outside the bundle. Persist an intended N to
   N+1 transition there **before** releasing data locks. Fence ordinary
   opens and cold links during handoff. Handle setup launch denial,
   process exit before installer completion, Mac swap failure and an old
   app retained under a recovery name. A restart must reconcile actual version, pending
   marker, installer liveness, schema, session and files before writes.
   Allow explicit stale-marker recovery after proving installation stopped.
   Repair on disk, prefer a forward fix and never downgrade data.
6. Test N to N+1 on a local endpoint with disposable keys. Refuse swapped
   valid packages, altered bytes, wrong keys, oversized chunked responses,
   stalls and low space before replacement. Inject failure between Mac moves,
   Windows launch denial, mid-install relaunch and failed first open.
   Demonstrate offline repair with local work intact. Keep old key-generation
   feeds serving the old-key-signed bridge containing the new public key and
   feed until the support cutoff. Include manifest trust. Test a laptop
   returning after N+2 without ever seeing N+1. On key loss, compromise or
   unsupported generations use a verified manual installer.

### How to prove readiness

- **Local first.** Write failing behavior tests before implementation.
  Run desktop TypeScript including generator scripts, Rust tests, formatting,
  strict Clippy, baseline checks, IPC conformance and affected web suites.
  Drive both packaged Mac builds on Apple Silicon, Intel via Rosetta.
  Demonstrate a failed startup fails the suite. Keep local Supabase isolated
  under the [shared-stack rules](../rules/local-supabase.md). Use seeded
  accounts, a test captcha, fake providers, fault injection and private
  fixture data. Before editing local Auth configuration for the T06 proof
  or T14, follow the shared-stack branch switch procedure. No CI triggers yet.
- **Real app automation.** [Tauri recommends WebdriverIO](https://v2.tauri.app/develop/tests/webdriver/)
  with `@wdio/tauri-service` and `driverProvider: 'embedded'`. It requires
  `tauri-plugin-wdio-webdriver` in a test build. The optional
  `tauri-plugin-wdio` adds backend access and mocking. Omit it unless
  needed. The standalone `tauri-driver` cannot drive WKWebView.
  Agents use the same embedded service and short WebdriverIO scripts,
  headless Playwright for browser journeys, and computer use for native
  dialogs and menus. Collect sanitized failure logs and screenshots.
- **Test the difference.** Build an instrumented package and a clean
  release-equivalent package separately. Require an off-by-default Cargo
  feature and isolated test configuration to register a driver or fake vault.
  Debug mode alone never enables either. Bind only to local test runs.
  Inspect Cargo features, bundle contents, config, running ports and
  commands. Fail release builds containing a driver, debug port, password
  login, test vault, mock credentials, dev endpoint, relaxed CSP or insecure updater.
  Exercise clean installs, OS launches, dialogs, and updates on the clean
  package too. A test with mocked IPC cannot certify the transport.
- **Before first push.** Retire the spike workflow and Electrobun entry,
  preload, Bun scripts, bindings, globals, DOM transport and obsolete
  exceptions. Preserve behavior tests under pnpm, Vitest and Cargo. Prove
  a fresh Bun-free install. Check 1 GB CSV and 200 MB transfer memory,
  cancellation, corrupt data, restart, stale authorization, sleep, proxy,
  low disk and update. Measure cold startup, first dashboard, large queries,
  model load, peak memory and installed size against fixed web fixtures.
- **CI only when locally ready.** Get explicit push approval. Run the same
  revision twice across [macOS 15 arm64, macOS 15 Intel and Windows x64](https://docs.github.com/en/actions/reference/runners/github-hosted-runners).
  Check available labels, disk budget and GUI session. Use deterministic
  loopback fixtures on native runners and a separate Linux job with local
  Supabase for real API contracts. Do not count a simulated server as real
  integration. Repeat the end-to-end run on a host with an isolated stack
  if a runner lacks it. Record every untested combination. Rosetta is not
  Intel hardware. A Windows runner does not prove a physical Windows 11 GPU.
- **Rehearsal.** Run the release pipeline with disposable identities under
  a nonpublishing job. Verify all three installers and updater payloads,
  including N to N+1 and a simulated schema freeze. Treat CI artifacts and
  logs as public. Upload no signing inputs, private fixtures or real profiles.
  Protect release jobs by reviewed tags, pinned dependencies, approval,
  minimum permissions and a separate environment. Pin actions by full
  revision and isolate trusted jobs from pull request caches and artifacts.
  Missing secrets, mismatched versions, test flags or partial asset sets
  must stop publication. Prepare
  release, repair, key-loss and renewal guides, privacy disclosures and
  a clean-machine results sheet.

### What still requires the owner

Start these stages after the separate Data Pages follow-up roadmap and
its release checks have finished. Defer real certificates and owner testing
until then.

Prepare and test the production Auth instructions locally by T32. In U2
the owner deploys the login, consent, relay and completion endpoints,
enables OAuth Server, sets the Site URL and authorization path, registers
public trial and stable clients and sets exact callback URLs. Check log
suppression, provider returns and captcha. Inject the actual client IDs
into the protected channel configurations and rebuild signed candidates.
Use inert client settings for the unpublished U1 signing checks if needed.

| Final stage | What only real conditions can prove |
| --- | --- |
| U1 | Obtain Apple membership, Developer ID Application and notarization credentials. Choose Windows signing provider and publisher. Create, back up and restore-test the real channel keys. Configure protected release approvals. Verify signatures, timestamps, real Team ID validation, notarization of the app including DuckDB and the DMG, and Windows publisher on unpublished packages. |
| U2 | Owner alone approves and merges into develop, triggering staging. Verify web behavior, then owner deploys production services and configures Auth. Test quarantined first launch, opening from the disk image, moving to Applications, cold sign-in links, real captcha, email, Google, billing, clean install, offline restart, sync and signed trial updates from GitHub Releases on both Mac architectures and Windows 11. Verify keychain continuity across upgrades, actual GPU performance and removal. Public prereleases are visible to everyone. |
| U3 | Freeze the baseline and require the post-launch migration check **before** a public build can carry durable data. Owner approves privacy language, version, tag, protected release and download page. Verify the public installer and first patch update with existing data. |

A local signature cannot establish Gatekeeper behavior on a downloaded,
quarantined app, real Apple team continuity, notarization acceptance, Windows
publisher trust or SmartScreen reputation. Reputation can take time even
after signing. Record those results explicitly. No production write, public
release or merge is implied by this proposal.
