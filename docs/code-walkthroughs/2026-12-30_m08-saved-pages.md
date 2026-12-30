# How data pages are saved

<small>Prepared December 30, 2026</small>

## 1. Purpose and flow

A workspace page now has an editable draft separate from its published snapshot. The editor reads a versioned document, saves changes against the revision it opened, and stops rather than overwrite a newer draft. The storage boundary also supports desktop's local database and keeps the development editor's browser storage separate.

```mermaid
flowchart LR
  Route[Workspace page route] --> Load[Load and validate draft]
  Load --> Editor[Page editor]
  Editor --> Saver[Debounced saver]
  Saver --> Store[Workspace store]
  Store --> Client[Draft client]
  Client --> Web[Web: database RPC]
  Client --> Desktop[Desktop: SQLite]
  Saver -->|stale revision| Held[Held version and recovery]
```

## 2. Store an editor-only draft

`supabase/schemas/18.data_pages__drafts.sql` adds one draft per page with document JSON, a revision, and the last updater and update time. Draft access requires permission to open and edit the page. The database checks that the document is an object and enforces revision progression even for direct writes. It serializes first-draft creation with legacy configuration writes and protects pages with drafts from subsequent legacy writes.

The save RPC in `supabase/schemas/50.rpc_data_pages__save_draft.sql` compares the expected revision atomically. Revision zero creates the first draft. Subsequent writes increment the matching revision. A mismatch returns a stale result and leaves the stored document available. For a page still in draft visibility, a nonempty title also updates its list name in the same transaction. The published snapshot has its own publish flow.

Creation and copying have their own RPCs. A new page and its initial draft are created together. A copy belongs to its caller and carries the supplied document, source restriction and publish settings in one transaction. Picture files use a separate copy step. The copy path rechecks access after locking the source so a concurrent permission change cannot silently produce a partial database copy.

## 3. Give web and desktop the same draft contract

`DataPageDraftClient` exposes reads, summaries, revision-checked saves, creation, copying and a closing handoff. The web implementation uses the authenticated database API. The desktop implementation uses SQLite transactions and keeps drafts on the computer. The text of a previously synced page opens on desktop without internet. Offline charts, numbers, and maps follow in M15. Copying a page requires the web path. Desktop snapshots and draft access are scoped to the account that can edit them. Requests bind to the account that opened the editor so a delayed write cannot be attributed to a different sign-in.

`createWorkspaceDataPageStore` adapts that client to the editor. It validates loaded JSON through `DataPageDocument`, refreshes page lists after confirmed saves, and distinguishes a conflict from a request whose response was lost. For an unanswered write, it checks both the stored author and the sent document before treating the next revision as its own. An unavailable account lookup can be retried. A known account switch expires the editor's store.

## 4. Save edits and protect the way out

`createDataPageSaver` serializes saves and waits one second after an edit before sending it. Edits arriving during a request remain pending. An unanswered save reports an unsaved state and retries. The page bar reports a lost connection for browser saves. Desktop saves go to SQLite whether the browser reports a connection or not. A stale revision stops automatic writes for conflict recovery. A confirmed refusal also stops retries and editing. The author can select and copy the text before leaving. `useDataPageSaving` connects the saver to page lifecycle events. When a web tab closes with a pending edit, the app attempts to send a keepalive request and the browser asks the author before leaving with an unconfirmed change. Choosing Stay keeps the local text and its ordinary save pending, so a rejected stale request can become a recoverable conflict.

`useGuardUnsavedPage` coordinates in-app navigation with pending saves. It waits for the current edit to settle and offers a choice when leaving could lose work. The workspace menu runs the same check before signing out from a saved page. Choosing Stay keeps the session, editor and pending changes available. While a saved editor is open, same-account session events refresh workspace data without rerunning routes. A different account or a sign-out still reruns them. Removed access is noticed when saving, copying or opening the page again. The page bar presents saving, saved and unsaved states, with labels for workspace, desktop and development storage.

## 5. Recover from concurrent edits

When the stored revision has advanced, the editor holds the local document instead of replacing it. The conflict notice lets the author show the newer version or keep the held document as a copy. `HeldVersions` retains stopped versions in the tab, including multiple conflicts, until the author explicitly releases them. Copy operations share an in-flight request so repeated activation does not create duplicate pages. When a copy cannot be confirmed, the notice asks the author to keep the tab open and check the dashboard list before trying again. If copying several versions before navigation partly fails, the original destination remains pending: retry copies only the remaining versions and continues there after success, while Stay cancels the navigation. Navigation guards protect held content as well as unsaved edits.

## 6. Open and list workspace pages

The workspace route and page list use the draft client behind the `enable-data-pages` feature flag. New pages start with an initial draft, and editable pages open in the page editor. The desktop records local creation with the creator's account in the same SQLite transaction. The route uses that record to open a page created on this computer. For a mirrored draft it checks the same page permission and grant as the server’s draft policy. A confirmed denial shows an access message and closes the draft to later offline opening for that account. The local document stays on the computer. The client can also read draft titles and save dates for a workspace. The list does not use them yet. Existing pages with legacy content continue through their existing route. Draft pages are excluded from chat cards. Loading handles unsupported newer documents and damaged content without writing over them, and the development-only editor retains its separate browser-backed store.

## 7. Verification and limits

The saving browser spec exercises creation and reload, offline retry, concurrent edits, copying, access isolation, keyboard use and closing a tab. Focused browser checks also cover the toolbar, writing, gadgets, keyboard and flag-off routes. The desktop storage path was exercised with a temporary SQLite database across reopenings, and the desktop test suite passed. The native desktop shell itself was not launched in that check, so its authentication, rendered label and process lifecycle were not verified there.

The close test pauses ordinary autosave, explicitly accepts the native close warning, and checks the complete persisted text after closing. A second close test dismisses the warning against a competing saved revision, then confirms that the retained local text can be copied and reopened. Both scenarios passed in headless Chromium and Firefox. Rendered checks covered English, Arabic and Portuguese at three widths, plus French conflict layouts. The checks observed the screen-reader live region in the DOM.
