# Avandar desktop on Tauri 2

**Approved on 26 December 2026.** The parts marked PX were added on 29 December 2026 and approved on the owner's behalf, not by the owner. See [Made for the owner](../roadmaps/2026-12-26-desktop-tauri-roadmap.md#made-for-the-owner). It replaces the August port proposal.

| Document | What it owns |
| --- | --- |
| This proposal | What runs on the computer, how it is protected, and what the desktop shell gives the offline core |
| [Offline design](2026-12-26-offline-first-architecture-design.md) | Offline reads and saves, sync, conflicts, permissions and milestones S01 to S23 |
| [Roadmap](../roadmaps/2026-12-26-desktop-tauri-roadmap.md) | The order of all work, the scope and acceptance criteria of each desktop milestone, and the owner's decisions D1 to D12 |

## Decision

Ship the same React product in one Tauri window on macOS 15 or later (Apple Silicon and Intel) and Windows 11 x64. Five parts are native:

1. **One session.** The person signs in with the normal browser. The native side keeps the session. The window never receives a token.
2. **One path to Supabase.** Every request goes through one native function that only accepts Avandar's own project and known kinds of request.
3. **One private folder per person,** where the offline core keeps its databases and files.
4. **One query engine.** Native DuckDB reads dataset files in place, inside a separate process that the operating system confines.
5. **One updater,** which only installs packages signed with our key.

The offline core decides what is saved, sent, merged and locked. This shell gives it six small [ports](#what-the-offline-core-gets-from-the-shell) and nothing more.

**Nothing is kept for compatibility.** Desktop has never been released. The local database starts fresh, and no Electrobun data or sign-in is carried over.

**Each milestone ships as a pull request.** Target `feat/tauri` or the parent
milestone's branch when stacked, never `develop` or `main`. Every merge needs
the owner's approval of that pull request. Follow the
[branch rules](../roadmaps/2026-12-26-desktop-tauri-roadmap.md#how-the-branch-works)
while work continues on the next milestone. At the review limit, open the pull
request with any outstanding items listed for the final milestone.

### What a person should notice

A desktop app earns trust in its first minute. These are requirements, and each has a milestone that tests it.

| Moment | What must happen | Milestone |
| --- | --- | --- |
| Download on a Mac | One file for every Mac. No choice between Apple Silicon and Intel | T29 |
| First open on a Mac | No security block. The app and the disk image are both signed, checked by Apple and carry the proof inside, so this also works offline | T29, U1, U2 |
| Download on Windows | The clearest route without a SmartScreen warning is the Microsoft Store. See [the Windows choice](#choices-for-the-owner) | T29, U1 |
| Install | No administrator password | T29 |
| Sign in | The browser opens, the person signs in as usual, and Avandar comes back to the front. If it does not, the page has a button | T14 |
| Every start | No keychain prompt, no firewall prompt, no permission prompt. The app opens no network port | T06, T29 |
| Update | Offered, never forced in the middle of work. Still signed in, and nothing lost | T28 |
| No connection | The app opens and works. Anything that needs a network says so before the person starts | S23 |

## What runs where

```text
Browser                         Avandar window (one webview, no token, no file access)
sign-in, Google picker,         React app, charts, maps, QETL planning, WebLLM, plugins
checkout, account pages                        |
      |                          typed operations, ordered events
      | link back to the app                   |
      v                                        v
+--------------------------- Tauri host, safe Rust ----------------------------+
| window, menus, dialogs, updater, logs                                        |
|                                                                              |
| session        project requests        offline core       query broker        |
|    |                  |                (SQLite, queue)          |             |
| OS credential         |                      |                 |             |
| store                 |              private folder: databases and files     |
+-----------------------|----------------------------------------|-------------+
                        v                                        v
              Avandar's Supabase project              DuckDB helper process
              (data, functions, storage)              no network, reads one
                                                      workspace's files only
```

**Why two processes, and not one or three.** People, the AI and plugins write SQL. DuckDB's own [security guide](https://duckdb.org/docs/stable/operations_manual/securing_duckdb/overview) says that untrusted SQL needs protection from the operating system, not only from settings. A separate process gives that. It also means that a query that crashes or uses too much memory ends the helper and not the app. No third process is needed. SQLite, the network and files stay in the host, behind typed operations that carry no SQL.

Follow the [Rust rules](../rules/rust.md): safe crates for system calls, bounded queues, and no unsafe code of our own.

### What was tried on the development Mac

macOS 26.3.1, Apple Silicon, 26 December 2026. No certificate was used.

| Question | Result |
| --- | --- |
| Can a Mac sandbox confine DuckDB? | Yes. The DuckDB 1.3.2 command line tool ran under a `sandbox-exec` profile. It read 30 million rows from the one allowed folder and used a scratch folder for a sort larger than its memory limit. It could not read another file, list the home folder, write next to the data, use the network or start a program |
| Does DuckDB still run every kind of read once it is locked to one file? | Yes, with DuckDB 1.5.5. All 12 kinds that the web accepts ran, including `PIVOT`, `EXPLAIN` and several reads in one run. All 10 attempts to read another file, use the network, write a file, load an extension or change a setting were refused. A locked session was ready in 8 ms |
| What does the sandbox cost? | A grouped query over those rows took 0.05 s inside and 0.04 s outside |
| Does the Mac load DuckDB's ready-made map file in a hardened app? | No. It loads only when library validation is turned off for that process |
| Does our Windows code compile on this Mac? | Mostly. Tauri, deep links, single instance, dialogs, the Windows credential store, AppContainer and job objects passed a compile-only check for Windows in seconds. The updater needs a Windows C compiler as well |
| Which DuckDB versions are in the repository? | The browser engine reports 1.4.4, the test engine is 1.5.5, and the desktop trial pins 1.4.1 |
| Does Supabase Auth accept an app link as a return address? | Its source accepts a registered custom scheme, compares it exactly, and requires PKCE. This was read, not run |

### What a straight port would miss

As of 29 December 2026, the [trial host](../../apps/desktop/src-tauri/src/lib.rs)
opens one window with the [ordinary web build](../../apps/desktop/src-tauri/tauri.conf.json).
DuckDB and credential storage are [tested separately](../../apps/desktop/src-tauri/tests/cross_platform_spike.rs).
The trial has no native app commands. These are the gaps between that window
and a working desktop app.

| What exists | What goes wrong if it is reused unchanged | What to do |
| --- | --- | --- |
| [Entry](../../src/main.tsx), [platform check](../../shared/platform/isDesktop.ts), [provider](../../src/config/platform/PlatformProvider/PlatformProvider.tsx) | The entry starts the web app's service worker and browser database. The desktop marker comes from Electrobun. Some modules pick the web version before the first render | A desktop build entry that chooses the platform before any client is imported, and a handshake with the native side. An IPC error never falls back to the web version |
| [CRUD factory](../../shared/RdbCrudClient/createRdbCrudClient.ts), [table list](../../apps/desktop/sync/syncable-tables.ts) | Simple calls use SQLite even for tables that are not there. Custom calls still use the web client. One screen can read from two places | Until the offline core serves a client, all its calls go online through the native path. The core then takes over whole clients, never half of one |
| [APIClient](../../src/clients/APIClient.ts), [raw responses](../../src/clients/fetchEdgeFunctionRoute/fetchEdgeFunctionRoute.ts), [auth](../../src/clients/AuthClient/AuthClient.ts) | JSON is encoded twice. Session lookups and password updates expect a session in the window | Encode once. Replace session objects with identity and status |
| Requests made outside those clients | [Analytics](../../src/lib/analytics/AnalyticsClient.ts) silently skips when there is no session. The [session refresher](../../shared/ServerApiClient/ServerApiSessionRefresher.ts), [catalog preview](../../src/lib/openData/fetchCatalogListingPreview/fetchCatalogListingPreview.ts), [Parquet download](../../src/clients/qetl/wrappers/DatasetParquetWrapper/DatasetParquetWrapper.ts) and [uploads](../../src/clients/storage/DatasetParquetStorageClient/startDatasetUpload.ts) go around the client. A request without a session can return no rows, which looks like an empty workspace | List every one, move it to the native path, and test each with a lost session |
| [Hosted chat](../../supabase/functions/chat/ChatRoutes.types.ts) | The stream gets its own browser session. Desktop selects the older streaming prompt, omits the saved-map flag on message requests and skips the [map check](../../src/clients/maps/readChatMap/readChatMap.ts) | Cover both paths in T08 and check the desktop switches in T09. See [Hosted chat](#hosted-chat) |
| [Shared DuckDB type](../../shared/platform/types/DuckDbClient.types.ts), [real methods](../../src/clients/DuckDbClient/duckDbClientMethods.types.ts) | The shared type has four methods. The app uses many more, and some callers import the browser engine directly | Put the real set of methods behind one interface with two engines |
| [Browser database](../../src/db/dexie/dexieVersions/dexieVersions.ts), [query cache](../../src/components/providers/AvandarQueryClientProvider/queryPersister/queryPersister.ts) | Datasets, snapshots and consent records can vanish without SQLite knowing. A saved cache can outlive a person's access | Nothing private stays in browser storage. See [below](#the-private-folder-and-browser-storage) |
| [HTML](../../index.html), [Vite](../../vite.config.ts) | Fonts, the feedback widget, the service worker and remote extensions assume a web address. A developer's cache hides what is missing | A desktop page with its own fonts, workers and icons. Test on a clean profile with no network |

Set each value once. The Tauri configuration holds the app identifier and the link scheme. The build variables hold the Supabase address, its public key, the OAuth client and the web address, and one build gives the same variables to the window's files and to the native side. The update key is built in as well. The native side uses only its own copy, never an address that the window supplies. Share links and QR codes always use the web address.

## The window

**Behavior.** Use the system's own web view, a normal Windows title bar, and space for the Mac's window buttons. Restore the size and position within the screens that are connected. Give the app real menus, translated through Lingui, with the usual keyboard shortcuts. A second launch brings the first one forward through the [single instance](https://v2.tauri.app/plugin/single-instance/) plugin.

**Starting when something is broken.** The window opens even if sign-in, the database or DuckDB fails to start. Each part reports its own state. A small page explains what the person cannot do, why if known, and what to do next. Offer retry only for a part that could start on another attempt. Keep [problem reports](#logs-crashes-and-problem-reports) available separately.

T35 provides a way to start native parts without blocking the main thread
or holding the host lock.
Retry uses the same path. A slow part must leave the window responsive and
the other parts usable. T06 uses that path for sessions and T10 for queries.
T25 offers the same problem report if the window cannot get its first snapshot.

**Choosing a recovery step.** Follow the [error message rules](../rules/error-messages.md) for the text and the code that selects it. Use a stable code or error type to choose [translated copy](../rules/i18n.md), with a useful fallback for an unknown cause. Never match or display an arbitrary error string. Log the original error where it is caught, including custom mutation error handlers, through the [restricted logger](#logs-crashes-and-problem-reports). Only safe diagnostic fields may be recorded.

Offer a one-click fix whenever the app can determine the change, check it against the original failure and make it without losing work or exceeding the person's permissions. Describe the change, including any partial result, and apply it only on request. Show at most three fixes, best first. Name an existing control when it already does the job. If no fix is possible, give instructions or name who can help.

**Closing.** One coordinator handles quit, close, restart and update. It asks when there is unsaved work or a running import, gives the core and running jobs a short time to finish, and then closes. A forced exit can skip all of this, so nothing may depend on it. The core is tested for that case.

T09 connects unsaved editor state to the host. A reload clears that window’s
editor flag. T11 keeps a running import independent of the window, including
on the startup recovery page. Every close request checks current work again.
Choosing Stay preserves the edit or import. Test system quit and logout on
the Mac as well as the close button. Repeat after the T28 upgrade.

### What the window may do

The window shows content from other people, plugins and AI. Treat it as able to call anything it has been given, and give it little.

- **A short list of operations.** Declare every command through [AppManifest](https://v2.tauri.app/security/capabilities/) and grant each one to the main window by name. No general file, shell, HTTP, SQL, credential or updater access. A test compares the granted list with the reviewed one.
- **Checked on the native side.** Every call is parsed again in Rust and checked for the current person and workspace. A file is named by a short-lived handle from a system dialog, never by a path.
- **One contract.** Keep the [typed contracts](../../shared/platform/ipc/contracts). Shared sample messages are parsed by both sides in tests. Errors carry a code, whether a retry makes sense, and safe details. The window uses these to choose the message. Codes and internal diagnostics stay out of the text.
- **It never navigates away.** Outside links open in the browser. New windows are denied.
- **A strict [content policy](https://v2.tauri.app/security/csp/).** Scripts, styles, fonts and workers come from the app only. Connections go to the app itself and the built-in map providers. No remote scripts and no `eval`. Plugins get [their own rule](#plugins).
- **Large results in pieces.** Query pages and file ranges cross as binary, one block at a time, and stop when the person leaves the screen.

Set Windows to `useHttpsScheme: true` from the first build, because changing it later changes the address that browser storage belongs to.

## Signing in and staying signed in

Release builds have one way to sign in: the browser. The captcha, sign-up, password reset and email confirmation already work there.

```text
Avandar app                       Browser                         Supabase Auth
  | make state and PKCE secret       |                                 |
  |-- open the sign-in page -------->|-- sign in, captcha ------------>|
  |                                  |   "Continue to the Avandar app" |
  |                                  |-- approve --------------------->|
  |<-- avandar://auth?code&state ----|<-- one-time code ---------------|
  |-- code and PKCE secret, over TLS, from Rust ---------------------->|
  |<-- session for this computer --------------------------------------|
```

This is the standard flow for installed apps ([RFC 8252](https://www.rfc-editor.org/rfc/rfc8252)) on the [Supabase OAuth server](https://supabase.com/docs/guides/auth/oauth-server/getting-started), with one registered public client and one exact return address.

- **Another app that sees the link gains nothing.** The code works once, for a short time, and only together with the PKCE secret. That secret never leaves the native side.
- **A lost link is not a dead end.** The page keeps an **Open Avandar** button until the code expires. The app shows **Waiting for the browser**, with Cancel and Try again. The attempt is kept in the credential store for 10 minutes, as long as the server accepts it, so the link also works if the app was closed in between.
- **Only expected links count.** The app accepts one address shape with the matching state. It ignores anything else, and it ignores a link it did not ask for.
- **The computer gets its own session.** It does not copy the browser's session. Signing out in one place does not sign out the other.

The OAuth server is in beta. T06 therefore starts with a short proof against local Supabase: sign in, refresh, Row Level Security, Storage and an edge function, all with a session from this flow. **Backup:** our own server issues a one-time PKCE code and an independent session. The app's side stays the same.

### The stored session

Keep the refresh token and a small identity record (project, person, name, last check) in the Mac Keychain or the Windows Credential Manager. Keep the access token in memory. On Windows use the store's `Local` setting, so the entry stays on that computer and does not roam. One owner refreshes the session, so many requests cause one refresh.

| Event | What the native side does |
| --- | --- |
| First start, or signed out | Ask the person to sign in. Local files alone never open a profile |
| Start, wake or reconnect | Refresh, even if the access token has time left. The core waits for the answer before it sends or pulls |
| No connection | Report **offline, known person**. The [offline core](2026-12-26-offline-first-architecture-design.md#access-and-what-stays-on-the-computer) decides how long that is enough |
| The server rejects the session | Report **rejected**, which locks the app. A timeout, a proxy error or a server error is never treated as a rejection |
| The credential store is locked or refuses | Explain how to restore access. Offer retry when it can work. Never open another profile and never reset |
| Sign out | Record that the person signed out, stop work, let the core lock the profile, delete the stored entry, and end the session on the server when it can be reached |

Automated tests use a fake store. A separate test uses the real Keychain with one stable test signature, because every rebuild with a new ad hoc signature would ask for permission again.

## One path to the cloud

Give the existing Supabase client a custom `fetch` that hands desktop requests
to one native function (D2). Calls outside that client, including the chat
stream, must use the same path. Keep the shared screens and parsers.

The native function:

1. accepts only Avandar's project address and only a listed table, procedure, function route or storage bucket. The list is generated from the typed routes and the schema, and from the [list of exceptions](2026-12-26-offline-first-architecture-design.md#s03-every-client-is-found-by-itself) once S03 has landed;
2. refuses requests from the window for sign-in endpoints or routes that hand out credentials. Google's file picker runs in the browser. Only the native side obtains the [consent secret](#desktop-consent-px1) for a desktop approval.
3. adds the public key and the person's session itself, and drops any such header from the window;
4. streams chat answers, cancels when asked, and moves large files straight between disk and network, in pieces that can resume;
5. uses the computer's proxy settings and trusted certificates, which many ministries and hospitals require;
6. says whether a failed request was **never sent** or has an **unknown result**.

If the reply was lost, explain that the app could not confirm the outcome.
Only suggest repeating a write when it is safe to do so. A lost reply alone
does not mean the change failed.

**Row Level Security stays the authority.** The native list exists to keep a mistake in the window from reaching other addresses. It is not a second permission system.

As milestones S09 to S21 move clients to the offline core, the window's use of this function shrinks to nothing. The core keeps using the same function for its own requests.

### Hosted chat

T08 carries both [chat requests](../../supabase/functions/chat/ChatRoutes.types.ts)
through the native session. Preserve the web contracts when T09 switches the
desktop clients over.

| Path | What the desktop must preserve |
| --- | --- |
| Streamed answer | Pass through server-sent events and cancellation. Keep `context.conversationDatasetIds` in its original order on every request. Only readable datasets appear. A removed dataset leaves a gap in the SQL aliases and a new dataset joins the next conversation |
| Message response | Preserve `supportsDashboardMaps` where the web opts in, the consent acknowledgements and retry context. Handle a `Map` block with its `mapId` and the separate `mapUnavailable` result. Case design stays outside the map flow |
| Both | Stop, a superseding question or a change of chat cancels the turn. Ignore late answers, cards, edits and fallback offers even if an earlier request finishes. Never replay a cancelled send |

The web stream uses prompt v7 for saved maps. Desktop currently selects v6.
For both hosted paths, the server loads maps for the caller's workspace and
filters them by readable source and boundary datasets. The app rechecks access
for preview, placement and each conditional save. Keep a failed lookup distinct
from an empty list. See the [saved-map contract](../archive/2026-12-21-dashboard-map-chat-design.md).

**Dashboard block confirmations.** The [message handler](../../supabase/functions/chat/PostChatMessages/runChatTurn/runChatTurn.ts)
can return a structured dashboard block with empty `assistantText`.
Preserve the block and any supplied prose. The [chat panel](../../src/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse/applyChatModelTurnResponse.ts)
uses [Lingui copy](../../src/components/ChatPanel/useAvandarChatRuntime/useChatRuntimeCopy.ts)
when no other text remains. Localize chart names and list plurals while
preserving the person's text and titles. Outside a dashboard, preserve Explorer query outcomes
or explain that a dashboard must be open. A verified map added to the open
editor is still unsaved. Keep that message separate from a confirmed save
to a closed dashboard. A stopped turn adds neither a block nor a confirmation.

Approvals belong to the person, workspace and exact text being sent. Keep the
[consent checks](../../src/components/privacy/privacy-helpers/PendingAcks.ts)
for chat, dictionary suggestions and PDF region assistance. Exclude unapproved
turns from hosted history, recaps and titles. Use the approved wording when a
person accepts a rewrite.

When a person [answers a clarification](../../src/components/ChatPanel/PendingClarificationBlock/useClarificationSubmission.ts),
keep the approved or masked answer in the message text. A preset can also
have a display label in `metadata.custom.clarificationPresetLabel`. Show it
in the local transcript only. For example, the person can see “Kings” while
the message contains `[Clarification answer: <value 1>]`. Use message content
for both hosted paths, offline turns, recaps and title excerpts. Keep the
existing consent filters and internal discovery markers.

After reopening a chat, use the same [answer display](../../src/components/ChatPanel/ChatThread/UserMessage/UserMessageTextPart.tsx)
as the web. Keep selected labels in order. Without a label, use the
[shared parser](../../shared/utils/chat/clarificationAnswerFormat.ts) for
presets, multiline custom answers and the translated “None of the above”.
Leave ordinary messages and malformed answers on the normal text and mention
path.

#### Desktop consent (PX1)

Keep the web consent screen and the server verifier. When a person approves
the final wording, the window gives Rust the workspace and that text. Rust
takes the person from the active session. It returns a random one-use handle.
Only Rust can request `chat/:workspaceId/session-secret`. No operation returns
a secret, signature or signed acknowledgement to the window.

Refresh the session before claiming the handle at dispatch. Check the person,
workspace, exact wording and five-minute limit from approval, even on retry.
Rust replaces the handle with a signed acknowledgement in just these fields.

| Request | Field | Wording to compare |
| --- | --- | --- |
| `messages` | `consentAcks[].ackToken` | The approved message in the request |
| `extract-measurements` | `ackToken` | `regionText` |
| `dictionary-suggestions` | `ackToken` | The text the existing TypeScript formatter supplies beside the request. The server still checks it against the body |

Reject a handle anywhere else before sending. A claimed handle is spent.
Only a definite session rejection permits a repeat with the same unexpired
acknowledgement. Never repeat an unknown result or a cancelled request. Keep
secrets and handles only in memory per person and workspace. Clear both on
lock, sign-out, person or workspace switch and window reload. Shared samples
must pass the existing server check for both web and native signers.

### Other journeys through the browser

A link back to the app is only a signal to look again. The app then reads the real state from the server. It carries no result and no secret. Each journey keeps a Refresh button in case the link is lost.

| Journey | How it works |
| --- | --- |
| Google Sheets | Connecting and choosing a file happen on the web page. The app receives a reference to the choice and loads the sheet through the existing routes |
| Checkout and billing page | Open in the browser. The app waits for the server's subscription state, which can arrive late |
| Invitations, account emails, password changes | Finish in the browser. The app refreshes. A link for another account is explained, not followed |

## What the offline core gets from the shell

The core is a Rust library that runs inside the host. These are its [six ports](2026-12-26-offline-first-architecture-design.md#what-the-desktop-shell-must-supply), and what implements each one.

| Port | Implementation here | Milestone |
| --- | --- | --- |
| **Host** | Typed operations and ordered events, granted to the main window only | T02 |
| **Session** | The session states above and the native request function | T06, T08 |
| **Profile** | One private folder per project and person. One process at a time holds it | T35 |
| **Files** | Private temporary file, check length and digest, flush, publish under a permanent name. Resumable transfer. Free space | T35, T08 |
| **Signals** | Start, foreground, wake, network change, before close, before update | T35 |
| **Local data engine** | Import a file to Parquet. Query complete local files | T05, T07 |

S09 connects these ports. Release the host and core locks before any network request, including session refresh and file transfer. Before accepting a reply, make the [checks in the offline design](2026-12-26-offline-first-architecture-design.md#what-the-desktop-shell-must-supply). A renewed session belongs to the person, so keep it when the workspace changes. Renewing replaces the stored refresh token. Run the [delayed pull](2026-12-26-offline-first-architecture-design.md#s04-a-whole-workspace-arrives-and-stays-correct) and [delayed send](2026-12-26-offline-first-architecture-design.md#s05-the-queue-survives-anything) checks through the main window.

The core owns its databases, their versions, upgrades and safety copies. The shell has no migration code, no frozen schema and no backup format of its own. A changed schema rebuilds the synced tables, as [the offline design](2026-12-26-offline-first-architecture-design.md#the-web-upgrades-and-later-schema-changes) describes.

### The private folder and browser storage

- **Place.** The system's local application data folder, under one stable app identifier. Development and automated tests use their own identifiers, each with its own folder, link scheme and credential entry. The project part of a folder's name comes from the Supabase address. From the first signed test version on, that address changes only in a version that also moves the folder and the stored identity.
- **Access.** Only the person's own system account can read it. Keep it out of backups and search indexing where the system allows.
- **Not encrypted by us.** Say so plainly before a person stores data. The system's disk encryption protects a lost computer. An administrator or anyone using the same system account can read the files. Credentials are in the credential store, not in the folder.
- **Uninstalling keeps local work.** Removing everything is a separate, explicit action inside the app (T27).

**The window keeps nothing private.** Run it in Tauri's [non-persistent mode](https://docs.rs/tauri/latest/tauri/webview/struct.WebviewBuilder.html#method.incognito), where cookies, IndexedDB and local storage end with the window. A second person can then never find the first person's data there, a lock only has to close the window and open a new one, and clearing browser data can lose nothing. Small preferences, such as language and panel sizes, move to a settings file. AI models are [kept as files](#offline-ai). The switch happens in T16, when the last item has moved.

### Publishing a file safely

Write beside the final place, check, flush, then rename under a permanent name. Flush the folder as well on a Mac. On Windows use a write-through move. Only then does the core save the record that points to the file. Tests stop the app at every step. A device that ignores a flush can still lose the last write in a power cut, and no app can prevent that.

## Native analytics

### One query path

```text
Explorer, dashboards, cases, maps, AI, publishing, plugins
                    |
      QETL: permissions, SQL analysis, which files are needed      TypeScript, shared with the web
                    |
      the query interface the app already uses
             |                         |
      browser DuckDB (web)      query broker in the host (desktop)
                                       |
                                DuckDB helper, reading Parquet in place
```

Keep [QETL](../architecture/qetl-architecture.md) and the SQL analyzer in TypeScript. They decide which datasets a query may use. Put a native engine behind the interface that the app already shares. Dataset files stay on disk and are read where they are, so nothing is copied into a second store. Results come back as Arrow pages, through the existing [conversion code](../../src/clients/DuckDbClient/duckDbArrowResults/duckDbArrowResults.ts). Keep the web's rules for column names, row numbers, freshness and cleanup.

A query for a public page never reads a private file, even when both have the same dataset ID.

T05 and T10 preserve [query cancellation](../../src/clients/DuckDbClient/duckDbRawQuery/duckDbRawQuery.ts)
through native DuckDB. Carry the stop signal through chat queries, value
lookups and chart checks. Wait for cancellation to finish before reusing a
connection. If the Explorer already owns the displayed query, stop only the
chat's wait for its result. Placing a saved map block needs no SQL.

Start from DuckDB 1.5.5, which the repository's own tests already use. The browser engine is 1.4.4. Run one shared set of queries on both and write down every difference.

### The confined helper

| | Mac | Windows |
| --- | --- | --- |
| How it is confined | The host starts the helper under a [sandbox profile](https://www.chromium.org/developers/design-documents/sandbox/osx-sandboxing-design/), the method Chromium uses | [AppContainer](https://learn.microsoft.com/en-us/windows/win32/secauthz/appcontainer-isolation), started through a reviewed safe crate, inside a job object |
| What it may read | The open workspace's dataset files, and the system files that every program needs | The same |
| What it may write | Its own scratch folder | The same |
| Network, other programs, credentials | None | None |
| State of the proof | Works on the development Mac | The crates compile for Windows. First run in T33 |

- **Inside the helper,** each query session gets its own in-memory DuckDB. It is created with exactly the approved files in `allowed_paths`, then outside access is turned off and the settings are locked. Extensions cannot be installed or loaded at run time.
- **The host stays in charge.** It limits memory, threads, scratch space, result size and waiting jobs. It stops the helper on a deadline or a lock and starts it again when needed. It gives the helper no token.
- **The sandbox boundary is one workspace.** Every file in that folder is one this person may already open, because the core removes the others. The finer limit per query comes from QETL and `allowed_paths`.
- **Imports and exports** are separate jobs with one chosen file each.

Apple documents `sandbox-exec` as deprecated, although macOS 26 runs it and large products depend on it. The launch is one function. **Backup:** the same helper with Apple's App Sandbox entitlement. On Windows, if AppContainer fails in T33, the backup is the browser engine in a worker for that system only, and the owner is told.

### What SQL people can run

**The desktop accepts what the web app accepts.** Both use the same [analyzer](../../src/lib/sql/DuckDbSqlAnalyzer). A rule of "one read-only `SELECT`", which this proposal had before, would take real queries away from people.

What the web app accepts today, checked by running the analyzer and by reading the code:

| Source | Accepted today |
| --- | --- |
| SQL editor in the Explorer, the SQL tab of a dashboard block, and a `sql` link | Any statement that reads: `SELECT`, `WITH` (also recursive), `FROM` first, `VALUES`, `DESCRIBE`, `SUMMARIZE`, `EXPLAIN`, `PIVOT`, `UNPIVOT`. Several reads in one run are also accepted |
| AI | It is told to write one `SELECT` or `WITH`. Its lookups of values must be one such statement of at most 2,000 characters |
| Published dashboards | One query that only reads published datasets |
| Plugins | One expression for a column. A full query is [planned](2026-11-06-plugin-ecosystem-design.md#compute) |

| What that rule would have removed | Why |
| --- | --- |
| `PIVOT` without a fixed list of values, also inside a larger query | DuckDB turns it into two statements, and its SQL serializer refuses it |
| `EXPLAIN` | It is not a `SELECT` |
| Several `SELECT` statements in one run | The rule allowed one |

**What may differ.** The web also lets a person run `CREATE TABLE`, `INSERT`, `UPDATE`, `DELETE` or `COPY` against the temporary database of the open tab. These change nothing that is saved, and the app cannot read a table made this way in a later query. The desktop may refuse them with a clear message. Nothing useful is lost. `SET`, `ATTACH`, `INSTALL`, `LOAD` and file readers are refused on both.

Product code that builds a temporary table, such as [the ontology designer](../../src/views/OntologyDesignerApp/ConceptMetaView/generateIndividuals/generateIndividuals.ts), uses a named operation for it and not free SQL.

**Why this is as safe.** The security limit is the confined helper with locked settings, not a list of allowed SQL words. Such a list breaks real queries, has to be repeated for every DuckDB version, and still leaves the parser itself exposed. The helper holds whatever a query tries.

### Which DuckDB parts ship

| Part | Why it is needed | How |
| --- | --- | --- |
| Core, `parquet` | Every dataset | Built in |
| `json` | [Map features](../../src/clients/maps/MapLayerSpatialQuery/FeatureSourceSqlHelpers/FeatureSourceSqlHelpers.ts) | Built in |
| `icu` | [Periods with time zones](../../src/clients/qetl/QueryMediator/conceptRelation/buildBucketedListValueSql/buildBucketedListValueSql.ts) | Built in |
| `spatial` | Every map calculation | D10, below |
| `excel` | Reading workbooks | Not used. A Rust reader does it. Compare with the web on shared files |
| Anything else | Connectors work through the server | Not shipped. A test fails if new code needs one |

This set is small and fixed. It does not grow with plugins. A plugin is data and web code, and uses these same parts.

### Map calculations on the Mac (D10)

A hardened Mac app only loads native libraries signed by Apple or by the app's own team. DuckDB's ready-made map extension is signed by neither. DuckDB also has its own signature inside the file, which an Apple signature would break.

| Option | Good | Bad |
| --- | --- | --- |
| **(a) Build the map extension into DuckDB. Chosen** | One fixed file, checked by Apple with the rest. No exception to any protection. Maps work at once, with no download | We build DuckDB ourselves, for each system. The app gets larger. Its geometry library, GEOS, is under the LGPL, so we must publish how to rebuild and relink it |
| **(b) Backup. Turn off library validation for the confined query helper only** and download DuckDB's own signed map file at first sign-in and with updates | No build of our own. DuckDB's signature check stays on, other extensions stay off and settings stay locked | One protection is off in the process that runs untrusted SQL, although the sandbox still holds it. Maps need one more download of about 20 MB before they work. Apple's approval of this setup is not proven |
| (c) A normal library, signed by our team, that contains DuckDB and the map parts | Helps if linking everything into one program fails. Also the simplest answer to the LGPL | Our own build is still needed. The team check can only be tested with a real certificate |
| (d) Map calculations in the browser engine | No native loading | A second engine in the window, with its 4 GB limit and copies of the data |
| (e) Change DuckDB's file so that it carries our signature | No build of our own | Breaks its own signature check. No longer recommended |
| (f) Do map calculations on the server | No map code in the app | Fails offline |

**How (a) is built.** The Rust crate can build in `json`, `icu` and `parquet`, but its build refuses extra extensions such as `spatial`. So build DuckDB once per system with its own [extension build](https://duckdb.org/docs/stable/dev/building/building_extensions), keep the result by version and digest, and link the crate to it. This is a separate, cached step. An ordinary app build does not repeat it.

[T34’s Mac builds](https://github.com/AvandarLabs/avandar/pull/408) verified option (a)
on Apple Silicon and under Rosetta. T05 links the kit only into the helper.
The projection database is embedded. Test an offline transform without an
external projection directory. T29 and T33 check that the shipped helper
can be relinked with a replacement GEOS on each architecture. Keep library
validation enabled.

**Fallback.** If the static build stops working, try the signed library (c).
If that also fails, use (b) for local builds only. The owner must approve
that exception before a signed release. T05 would start the helper with
the exception, T10 would add the download and its messages, and T29 and U1
would check that Apple accepts it.

### Import, save and maps

- **Import.** The system dialog or a dropped file gives the native side access. The window gets a name and a handle. CSV, Excel and Parquet are converted outside the window with limits on memory, rows and unpacked size. PDF table selection stays in the window, and the chosen rows are converted natively. On Windows, native file drop replaces drag and drop inside the page, so test the dashboard editor together with it.
- **Original files stay on this computer.** Only the Parquet version can be uploaded, and only if the person chose that.
- **Save and export.** One save service replaces browser downloads. Ask before replacing a file, write beside it, then swap. Cancel is not an error. The drawing of charts and PDFs stays shared with the web.
- **Built-in map backgrounds** are listed one by one in the content policy.
- **Backgrounds from a custom address** work as on the web. The native side fetches these images: HTTPS only, images only, with a size limit, no credentials and no addresses on the local network. It uses the computer's normal proxy. This keeps the window's policy closed.
- **No connection.** Layers, boundaries, editing and PDF export work on a plain background. Street maps are not stored for whole regions, because that depends on each provider's terms.
- **Privacy rules for places** stay with the shared code. If a layer cannot be shown in its permitted form, it is not shown.

### The Maps sheet (PX2)

The web keeps its new tab. On desktop the canonical Maps link in chat opens
a modal sheet the size of the slate over any view, online or offline. Leave
the underlying view mounted and its route untouched. Use the existing Maps
list and editor inside the sheet, including their internal links. Check the
workspace and the exact encoded link shape. Never change workspace from the
link. Preselect only a readable dataset. Otherwise show the ordinary list.
Opening writes nothing. Only someone who can manage maps can choose Create.

Keep focus inside the sheet. Escape requests close. Respect the map editor's
save rules, asking before close for pending or failed saves. Return focus to
the link, or to the chat box if the link is gone. Quitting checks both layers.
Adding to the dashboard underneath places the block in the open editor,
unsaved. Ask before opening a different dashboard if there is unsaved work.

T13 checks keyboard access, reduced motion, every language, right-to-left
layout and memory with both views open. T16 can offer the link offline.
T24 supplies the offline list and maps. Until then, explain missing data.

## Offline AI

Keep the web app's [engine](../../src/stores/OfflineChatEngineStore/createLocalModelRuntime/createWebLlmModelRuntime.ts), models and tools (D4). It needs WebGPU, which the Mac web view has from macOS 26. On other computers the app explains why offline AI is missing, and everything else works.

Download a model through the native Files service: check free space first, resume after a break, and compare digests. The engine then reads it from a read-only address inside the app. This is more work than the browser's own cache, and it stays because the window keeps no data after it closes, and a Mac web view does not promise to keep several gigabytes. **T16 tests first** that WebLLM can read this address and run without a lasting second copy.

The app never sends a question to an online model because the local one failed. Consent before data leaves the computer uses the same screen, rules and server check as the web.

In each mode, follow-ups share the active chat's conversation. Keep each
workspace, person and chat separate. Switching chats saves the outgoing
[thread and context](../../src/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers.ts)
under their original owner and cancels the turn. After an offline restart,
read the available dataset schema from local records even with empty browser
storage.

Offline chat keeps the web's existing limit. It can link to Maps for a known
dataset, but asks the person to reconnect to find or insert a saved map. Maps
already on a dashboard still render offline under T24.

## Plugins

**A new plugin needs no new desktop build.** A plugin is an `.ava` file with data and web code. It uses functions that the app already has. Only a new native ability needs an app update.

The approved [plugin design](2026-11-06-plugin-ecosystem-design.md#decisions) already decides who may run where, and the desktop follows it:

| Plugin | Where it runs | What it can reach |
| --- | --- | --- |
| From the Avandar team, signed and marked trusted in our registry | Inside the app, as on the web | What the app's own screens can do for this person. No token and no direct file access, because the window has neither |
| From anyone else, or made in a workspace | In a worker inside a sandboxed frame, as on the web | Only the plugin functions the person approved. No native operation, no storage, no network of its own |
| Content only | Nothing runs | Its files are imported like a person's own |

**D11 is withdrawn.** It asked whether every downloaded plugin must run in the sandbox. The approved plugin design had already answered that. A different desktop rule would mean that some plugins work on the web and not here.

**What the desktop work delivers (T36)** is room for this and the proof that it holds, not the marketplace:

1. Installed plugin files are kept on disk under their digest, and checked each time they are read.
2. The app serves them from one read-only address of their own. The content policy allows scripts from that address and from the app, and nowhere else.
3. The sandboxed frame has its own policy with no network. Native operations are granted to the main window only, and a test calls each of them from inside the frame.
4. Two test plugins, one trusted and one sandboxed, are installed **after** the app was built. They run, restart offline, update and are removed.
5. Full queries from a plugin take the same path as every other query: permissions, analyzer, helper.

The registry, signatures, revocation, the `.ava` installer and the marketplace belong to the plugin project. If the frame proof fails on one system, sandboxed plugins stay off there until it is fixed. They never move into the main window.

## Product coverage

The desktop app must do everything the web app does, or say why not. For each area, check online, offline, offline after a restart, and after reconnecting. A failed request must never look like an empty list or a finished save.

| Area | What needs care |
| --- | --- |
| Sign-in, registration, password recovery | All of these routes lead to one **Continue in your browser** screen. No password form and no captcha in the window |
| Home, onboarding, profile, settings | Workspace picker, creating a workspace, roles, tags, language, privacy. The [new user guide](../../src/components/Nux/useNuxEligibility/useNuxEligibility.ts) follows the same role, width and plan rules as on the web (PX6) |
| Permissions and plans | Private items, shares, group shares, invitations, seat and plan limits, against the [real rules](../architecture/permissions-architecture.md) |
| Data Manager | Choose and drop, preview, replace, column types, storage choice, delete. A large file, a PDF, a missing original, a locked file |
| Connectors and catalog | File links, Sheets, saved Postgres connections, live refresh, catalog search and samples, large datasets in parts, background jobs. Keep the last allowed copy when offline |
| Explorer | SQL editor, structured queries, distinct values, paging, charts, exports, saving to a dashboard. A cold cache, stale live data and chat blocks that run as queries without claiming a dashboard edit |
| Dictionaries, crosswalks, concepts | Code lists, conversions and linked values. [Permitted layouts and mappings](2026-12-26-offline-first-architecture-design.md#crosswalks-with-limited-access) only, including in exports after an offline restart. Column order and time zones after a reload |
| Case Manager | Lists, forms, drafts, mentions, reactions, [activity](../architecture/case-activity-architecture.md), [gadgets](../architecture/gadgets.md), links to one case |
| Dashboards and publishing | Editor drag and drop, preview, autosave, publish and unpublish, QR code, public links, embedded maps. Outside readers always get a web link |
| Maps and places | Conflicts, backgrounds, styling, points, heat, areas, safe displacement, notes, place search, snapshots, PDF. A link from chat can preselect a readable dataset. Only the create button writes a map |
| Saved maps in dashboard chat | Both hosted paths. A block in the open editor stays unsaved. A confirmed card for a closed dashboard appends once, even on retry. Check lost access, a stale target, translated errors and the link to Maps without losing edits |
| Chat and privacy | Online and offline answers, stop, chat and account switches, tools, stable dataset aliases, consent, history, consent export, titles and follow-ups |
| Plugins | The [two bundled plugins](../../plugins/bundled.yaml): settings, commands, charts, data slots, imported content, removal |
| Copy, links, print | Copied links use the web address. Copy text and images, context menus, print, show in folder |
| Exports | CSV, Excel, text, images, QR code, consent record, dashboard and map PDF. Long and international names, cancel, replace, full disk |
| State that lives in the browser today | Chat threads, drafts, the Explorer's last query and chart, language, flags and model choice each get a home that survives a restart |

**New user guide (PX6).** T31 enables the guide for eligible workspace
owners and settings admins in a wide window. Use the last known plan offline.
Share one progress record per person with the web and respect completion or
dismissal there. Wait until sign-in, plan selection, the initial workspace
download and recovery have finished. Adding a dataset, querying it and
building a dashboard work offline. Only publishing pauses. Show the blocked
step, resume on reconnect and count it only after the server confirms it.
Test highlights in the packaged app with the keyboard, right-to-left layout
and all languages. Fix misplaced highlights before delivery. If they cannot
be made reliable, leave the guide off with a written reason. Carry the guide
into the Data Pages follow-up.

Keep this list as a tested inventory. Each route, table, procedure, function, bucket, worker, outside address and export points to a test or to a written reason. A new one without either fails the check.

## Logs, crashes and problem reports

- **Logs** stay on the computer, with a size and age limit. They hold codes and counts, never a token, SQL text, a path or a person's data. Tests plant marker text and search for it.
- **Crashes.** The app writes a small marker while it runs. On the next start it can tell a normal exit from a crash, and says **unknown** when it cannot tell.
- **Usage events and crash records** wait in one small queue and are sent once, with their original time, if the person agreed. Capture the emitting build ID and app version with each event and keep both across upgrades and retries. If they decline, the queue is emptied.
- **Problem reports.** The person sees exactly what will be sent, can remove parts, and can save it as a file. Sending uses the same queue. The dialog works when the database or DuckDB is broken, because it needs neither.

No crash dump leaves the computer, and there is no outside crash service.

## Installing and updating

| Target | What people download | Notes |
| --- | --- | --- |
| Mac, both kinds | One disk image with one [universal app](https://v2.tauri.app/distribute/app-store/) | Nobody has to know which chip they have, and there is one package to sign, check and update. The cost is a larger download, because native code is included twice. **T29 measures it.** Above 250 MB, ship one image per chip |
| Windows 11 x64 | One [installer per person](https://v2.tauri.app/distribute/windows-installer/), no administrator needed | Windows 11 already has the web view. The normal installer fetches it if it is missing. The Store version carries it inside (about 127 MB more), because the Store requires an installer that downloads nothing |

Every program file is signed, inside first. The main app keeps the hardened runtime with no exception. A check opens each package and lists its files, signatures, system versions and licences.

### Updates

Use the official [updater](https://v2.tauri.app/plugin/updater/), called from Rust only. The trial pins version 2.10.1. Move to 2.14.1 or later, together with the matching Tauri version and command line tool. This needs Rust 1.90 or later, so the desktop crates state a higher minimum than the 1.85 in the Rust rules.

| Risk | What covers it |
| --- | --- |
| Changed or foreign package | Our update key. The public half is in the app, and the updater checks the package again just before it installs |
| An old version offered as new | The version is part of the signature (`requireSignedVersion`), and downgrades are off |
| The Mac swap fails halfway | Since 2.13.2 the updater swaps in one step or restores the old app |
| The Windows installer does not start | Since 2.11 this is reported and the app keeps running |
| Unsaved work, a running import | The [closing](#the-window) question runs first. Nothing restarts without a yes |
| A new version changes the local database | The core keeps a safety copy, and an older app refuses to open a newer database ([S11](2026-12-26-offline-first-architecture-design.md#s11-local-data-survives-an-app-upgrade)) |
| The update key must change one day | The address of the feed includes the key's number. The old address keeps offering a version that knows the new key |
| The key is lost | Installed apps cannot update. The download page and a guide cover it, and U1 restores the key from a backup once to prove that it works |

These parts of the updater were read in its source and change log. T28 tests them here.

**One app, not a trial app beside a stable one.** Test versions are numbered `0.1.0-beta.1` and so on, and read a beta feed. They have the same identity as the final app and then update to 0.1.0. This tests the real path, including whether the Mac keychain still trusts the app after an update. Two apps with separate names, keys, sign-in clients and folders would double the setup and never test that step. A tester's data is protected by S11 like everyone else's. Beta versions on GitHub are visible to everyone, but the website does not link to them.

## How readiness is proven

| Layer | Tool | Where |
| --- | --- | --- |
| Rust and TypeScript behavior | `cargo test`, Vitest, written before the code | Every change |
| Both sides agree on messages | Shared sample messages, parsed by both | Every change |
| The real packaged app | [WebdriverIO with Tauri's embedded driver](https://v2.tauri.app/develop/tests/webdriver/) (D9) | Every milestone |
| Interactive checks in the app | Short scripts through the same driver | Every milestone |
| Browser pages, such as sign-in | Playwright, headless | T14, T15 |
| Menus, system dialogs, real drops | Computer control | Only where nothing else works |
| Windows, real Intel, macOS 15 | The same checks on GitHub | From T33 |

- **No GitHub desktop builds before T33.** Leave the manual spike workflow idle.
  Test on Apple Silicon in every milestone. Run the Intel half through Rosetta
  whenever native code or packaging changes.
- **Check each published head locally.** The [develop checks](../../.github/workflows/pr-develop.yaml)
  do not run for milestone pull requests. Run the applicable suites on that
  commit, with one end-to-end spec at a time.
- **Two builds.** One contains the test driver. The release build does not, and a check refuses a release build that contains the driver, a password form, test credentials, a development address or a relaxed setting. Install, launch and update are tested with the release build.
- **Packaged checks.** Register the single-instance plugin first in both builds.
  T35 checks the first screen and a second launch with the driver connected.
  T06 allows loopback addresses for local services. Keep one isolated home
  across restarts within a test. Default runs share no state.
- **Build inputs.** Driver and release builds use the same external Rust
  dependencies. Changes to their manifests or sources invalidate the driver
  cache. A copied or mounted release needs evidence of its capabilities and
  web files from that same build. Check Windows executables and installers too.
- **Local services only.** Local Supabase, test captcha keys, stand-ins for Google and billing, a local proxy with a private certificate, and a proxy that drops connections.
- **Windows as early as possible.** T01 adds the compile-only check for Windows to the local checks, so that wrong types and missing functions show up at once. It cannot show how Windows behaves.
- **Rehearsal before accounts.** T32 runs the whole release with throwaway keys, publishes nothing, and stops when a secret is missing.

## Risks

| Risk | What shows it first | What happens then |
| --- | --- | --- |
| **Windows is first run very late (T33).** This is the largest risk, and it follows from starting desktop builds on GitHub in T33 | The compile-only check from T01. Each milestone lists its Windows code | Reserve time for fixes in T33. A Windows 11 virtual machine on the development Mac would bring the first run forward without CI. It needs the owner to install and license it, so it is optional |
| The map extension cannot be built in | T34, in the first wave | Option (c). If that fails too, (b) in local builds until the owner decides |
| The Supabase OAuth server does not fit | The proof at the start of T06 | The one-time code from our own server |
| WebLLM cannot read models from the app's own address | The test at the start of T16 | A named browser store that holds only public model files |
| The long branch drifts from `develop` | Every sync | Sync before each wave, fix before new work |
| The offline work changes many shared clients at the same time as T09 and T10 | S03 and S06 | The roadmap says which one lands first |
| Apple refuses the package | U1 | T29 checks everything that can be checked locally. The likely cause is D10 |

## Alternatives

| Alternative | Why not |
| --- | --- |
| Keep the browser's DuckDB on the desktop | The least work, and the backup for Windows. But it is limited to 4 GB and copies data into browser memory. Large datasets are a main reason to install an app |
| Run DuckDB inside the host | One process fewer. A crash or a memory limit would close the app, and untrusted SQL would run beside the session |
| A Node helper | Brings back the packaging and supervision that this change removes |
| A native command for each feature | Rewrites every screen, and every new feature needs desktop code |
| Give the window a token | Simple, but a plugin or a script fault could then take the session |
| Show the captcha inside the app | It may be refused, because the app has no normal web address |
| A local web server for the sign-in return | Opens a port, can trigger a firewall question, and needs a fixed port for the exact return address |

### What this final pass removed

The aim was to reach the same goal, as robust and as easy to maintain, with less.

| Removed | Replaced by | Why nothing is lost |
| --- | --- | --- |
| A second, native SQL parser with a list of allowed functions | The shared analyzer, and the confined helper as the limit | The parser never was the protection. It refused real queries and had to be redone for each DuckDB version |
| An XPC service, a helper restart for each new set of files, and a check of every result page | A child process under a sandbox profile, with one locked database per session | The same limits hold, and were tested on the Mac |
| A server relay for the sign-in return, with its own secret and polling | The standard PKCE return, with a button on the page | A stolen link is already useless without the PKCE secret |
| A typed native command for each database call | One checked `fetch` | The server's row rules decide access either way. Screens stay as they are |
| Frozen schema, converter, own backups, clock service | The offline core's own rules | The core rebuilds synced tables and keeps unsent work (S11) |
| A trial app beside the stable app | Beta versions of the same app | Nobody has the app yet, and testers' data is kept. It also tests the real update |
| Our own signed update feed, repair installer and transition marker | The official updater, version 2.14.1 or later | It now covers each failure those parts were for |
| One browser store per person, retired and deleted on each switch | A window that keeps nothing | What was never stored cannot leak or be left behind |
| A native consent dialog with its own copy of the rules | The web's screen and server check | Two copies would drift apart. The server decides in both cases |
| Address pinning, a ban on proxies and per-device approval for map images | A native image fetch with simple limits | Custom maps work as on the web, also in organizations with a proxy |
| Two Mac downloads | One universal app | Nobody can pick the wrong one. Size decides, in T29 |
| A separate queue and receiver for problem reports | The event queue | The same preview, delivery and offline behavior |
| The offline web view installer for everyone | Only in the Store version | Windows 11 already has the web view |
| A desktop-only sandbox rule for Avandar's own plugins (D11) | The approved plugin design | Trusted plugins can do no more here than on the web |

**What stays, because it is needed:** the confined helper, the native session with one refresh, no token in the window, the closed content policy, exact sign-in returns with PKCE, safe file publishing, native model files, the product inventory, two separate builds, and the rehearsal with throwaway keys.

## Choices for the owner

D1 to D10, D12 and O1 to O4 are decided. None is open. The roadmap records each
answer.

**Why the Windows app goes to the Store (D12).** The Store is the main link, and the same signed app is also on our site for organizations that block the Store. Microsoft says that [newly signed apps are flagged](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation) until they build a reputation, that the expensive EV certificates no longer avoid this, and that Store apps do not show it. The Store accepts our own installer if it is [signed, silent and complete](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msi/app-package-requirements). So a signing service is needed in both cases. Microsoft signs only the MSIX format itself, which Tauri does not produce.

## Milestones

The [roadmap](../roadmaps/2026-12-26-desktop-tauri-roadmap.md) has the scope, dependencies and acceptance criteria. This is the full list. Work in a wave can run together when edits and checks are independent.

T milestones are the desktop app. S milestones are the offline core and are defined in the [offline design](2026-12-26-offline-first-architecture-design.md#milestones). U stages need the owner.

| Wave | ID | Outcome |
| --- | --- | --- |
| 1 | T01 | One command builds, opens and tests the real app on one Mac |
| 1 | T02 | A real window starts, and explains itself when something fails |
| 1 | T03 | Every build says exactly which code it is |
| 1 | T34 | DuckDB with map calculations works in a hardened Mac app (D10) |
| 2 | T35 | Each person has a private folder, and files are published safely |
| 2 | T06 | After T35, a person stays signed in and can reopen the app offline |
| 3 | T05 | DuckDB queries files on disk from a confined helper |
| 3 | T08 | All cloud traffic goes through one native path |
| 3 | T14 | People sign in through the browser |
| 4 | T07 | CSV, Excel and Parquet files are converted natively |
| 4 | T09 | Tauri is the only desktop app. Electrobun and Bun are gone |
| 5 | T10 | Every screen queries native DuckDB |
| 5 | T12 | Every export saves a real file |
| 5 | T13 | Links and outside content behave |
| 5 | T25 | Logs, crashes, usage events and problem reports |
| 5 | T28 | The app updates itself, proven with a throwaway key |
| 6 | T11 | People add data from files on their computer |
| 6 | T15 | Google, billing and account emails return to the app |
| 6 | T29 | Installers and signing, proven with throwaway certificates |
| 6 | T36 | A plugin added later runs without a new build |
| 7 | T16 | The assistant works offline, including conditional chart saves after S15 |
| 7 | T24 | Maps work without a connection, including conditional map saves after S15 |
| 8 | T27 | People can see and free disk space, and recover from damage |
| 11 | T31 | Every feature is checked in the real app, on the development Mac |
| 12 | T32 | The release is rehearsed on a Mac and handed over |
| After T32 | - | Write and deliver the Data Pages follow-up (D7). Its plan is approved on the owner's behalf. Repeat affected T31 and T32 checks |
| 13 | T33 | First desktop builds on GitHub. Prove Windows, real Intel and macOS 15 on the pushed commit under [PX4](../roadmaps/2026-12-26-desktop-tauri-roadmap.md#made-for-the-owner) |
| After T33 | - | [Final follow-up milestone](../roadmaps/2026-12-26-desktop-tauri-roadmap.md#final-follow-up-milestone) for T01-F1, T34-O1, T34-O2, T34-O3 and later items. One slice and one pull request per item |
| Owner only | U1, U2, U3 | Accounts and certificates, then merge and tests on clean computers, then launch |

| Wave | ID | Outcome |
| --- | --- | --- |
| 1 | [S01](2026-12-26-offline-first-architecture-design.md#s01-one-comment-makes-the-whole-trip) | One comment makes the whole trip |
| 2 | [S02](2026-12-26-offline-first-architecture-design.md#s02-the-server-functions-are-complete) | The server functions are complete |
| 2 | [S03](2026-12-26-offline-first-architecture-design.md#s03-every-client-is-found-by-itself) | Every client is found by itself |
| 3 | [S04](2026-12-26-offline-first-architecture-design.md#s04-a-whole-workspace-arrives-and-stays-correct) | A whole workspace arrives and stays correct |
| 3 | [S05](2026-12-26-offline-first-architecture-design.md#s05-the-queue-survives-anything) | The queue survives anything |
| 3 | [S10](2026-12-26-offline-first-architecture-design.md#s10-records-for-this-computer-only) | Records for this computer only |
| 4 | [S06](2026-12-26-offline-first-architecture-design.md#s06-conflicts-keep-both-versions) | Conflicts keep both versions |
| 4 | [S07](2026-12-26-offline-first-architecture-design.md#s07-combined-reads-and-server-answers-work-offline) | Combined reads and server answers work offline |
| 4 | [S11](2026-12-26-offline-first-architecture-design.md#s11-local-data-survives-an-app-upgrade) | Local data survives an app upgrade |
| 5 | [S08](2026-12-26-offline-first-architecture-design.md#s08-people-see-what-is-waiting-refused-or-replaced) | People see what is waiting, refused or replaced |
| 5 | [S09](2026-12-26-offline-first-architecture-design.md#s09-the-core-runs-inside-the-desktop-app) | The core runs inside the desktop app |
| 5 | [S12](2026-12-26-offline-first-architecture-design.md#s12-several-records-at-once-and-dataset-procedures) | Several records at once, and dataset procedures |
| 5 | [S14](2026-12-26-offline-first-architecture-design.md#s14-dataset-files-have-versions) | Dataset files have versions |
| 6 | [S13](2026-12-26-offline-first-architecture-design.md#s13-access-ends-when-it-should) | Access ends when it should |
| 6 | [S15](2026-12-26-offline-first-architecture-design.md#s15-the-remaining-procedures-work-offline) | The remaining procedures work offline |
| 6 | [S17](2026-12-26-offline-first-architecture-design.md#s17-sharing-and-roles-prepare-then-confirm) | Sharing and roles: prepare, then confirm |
| 6 | [S22](2026-12-26-offline-first-architecture-design.md#s22-the-package-works-in-another-project) | The package works in another project |
| 7 | [S16](2026-12-26-offline-first-architecture-design.md#s16-import-offline-and-transfer-files) | Import offline and transfer files |
| 7 | [S18](2026-12-26-offline-first-architecture-design.md#s18-invitations-and-members) | Invitations and members |
| 7 | [S19](2026-12-26-offline-first-architecture-design.md#s19-billing-and-creating-a-workspace) | Billing and creating a workspace |
| 8 | [S20](2026-12-26-offline-first-architecture-design.md#s20-publishing-and-server-jobs) | Publishing and server jobs |
| 9 | [S21](2026-12-26-offline-first-architecture-design.md#s21-no-exceptions-are-left) | No exceptions are left |
| 10 | [S23](2026-12-26-offline-first-architecture-design.md#s23-a-full-day-offline-at-full-size) | A full day offline, at full size |

**When the offline work can start in the app.** Eighteen of the 23 S milestones need nothing from the shell.

| Offline milestone | Can start when these desktop milestones are done |
| --- | --- |
| S09 | T09, which includes T01, T02, T06, T08 and T35 |
| S13 | None beyond S09 |
| S16 | T11, which includes T05, T07 and T10 |
| S20 | None beyond S16 |
| S23 | T15 and T25, in one packaged app |

## What stays unproven until the end

| Unproven | Until |
| --- | --- |
| The app on Windows: the helper's confinement, the credential store, links, the installer, updates | T33 |
| A real Intel Mac, and macOS 15 | T33 |
| Apple accepts the package, including DuckDB with map calculations | U1 |
| No warning on a stranger's Mac, and what Windows shows | U2 |
| The saved session survives an update with the real signature | U2 |
| Real captcha, Google, billing and email | U2 |
| Offline AI on Windows, and on a computer with 16 GB | U2 |

**Stop before U1.** The owner handles U1 through U3, including the merge from
`feat/tauri` into `develop` in U2, production changes and launch.
