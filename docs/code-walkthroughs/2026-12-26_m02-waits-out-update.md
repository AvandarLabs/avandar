# Waiting out breaking app updates

<small>Prepared December 26, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>72</td><td>Insertions (+)</td><td>5,577</td></tr>
> <tr><td>Added</td><td>31</td><td>Deletions (-)</td><td>140</td></tr>
> <tr><td>Deleted</td><td>0</td><td>Net change</td><td>+5,437</td></tr>
> </table>

</small>

## 1. Purpose

A browser tab running Avandar can outlive the release that opened it. When a database release renames the main dashboards table, requests from the older tab fail with missing-table errors, column or role parse mismatches, or false access-denied redirects. Reloading manually does not reliably recover because the installed offline service worker can serve the old app again, and forcing an immediate reload interrupts active file uploads, background data conversions, or map saves.

This change:

- Detects when a breaking release renames the `dashboards` table, without triggering in development or desktop builds (§4).
- Clears the stale offline copy<sup> G3</sup> and automatically retries reloading up to 30 times, delaying offline service worker re-registration until the reloaded tab is healthy (§5).
- Holds automatic reloads while file uploads, background parquet conversions<sup> G4</sup>, or in-flight and unsaved map edits are still active (§6).
- Covers the mounted app with a full-screen update dialog above notifications and active modals while blocking background clicks, focus, and keyboard shortcuts (§7).
- Adds a loopback production-build end-to-end test harness for real service worker updates, and also ships an unrelated preflight<sup>G6</sup> check rejecting non-local Supabase URLs in browser tests (§8).

## Decisions made for you

Made during planning and building so that work could continue. The owner has not
confirmed them.

### PX53. What the update screen says (2026-12-26)

**Question.** While the database is being updated, people see a full-screen
message titled "Avandar is being updated". What else does it say?

**Chosen.** Those words, without a countdown.

**Why.** It says what is happening, how long it takes and that nothing has to be
done. The interruption is planned at 5 to 10 minutes, so "a few minutes" is
fair.

| Also considered | Why not |
| --- | --- |
| The same with a countdown to the next try | Draws attention to a number nobody can act on, and starts again every minute |

**Recommendation followed:** yes.

**Affects.** Four new texts in all languages.

**To change it.** Text only.

### PX54. The first reload after an update starts (2026-12-26)

**Question.** The spec says the app reloads every minute while the database is
being updated. Does the first reload also wait a minute?

**Chosen.** The first one comes after about 5 seconds, then one every minute, 30
in all.

**Why.** Someone who returns to an open tab after the update waits seconds and
not a minute. Five seconds are enough to read the title, so the page does not
seem to jump without a reason.

| Also considered | Why not |
| --- | --- |
| Always wait the full minute | A minute of waiting for something that is already done |

**Recommendation followed:** yes.

**Affects.** One extra request for each open tab at the start.

**To change it.** One number.

### PX55. Unsaved work when the update message appears (2026-12-26)

**Question.** The update message can appear while something is not saved yet.
Does the page still reload by itself?

**Chosen.** The automatic reload waits while an upload is running or a map is
still saving. After 30 tries, "Try again" reloads and the browser asks first.
Unsaved edits on a dashboard are lost, as the notice before the update says, and
do not hold the reload. Each minute of waiting counts as a try, so the button
appears after about 30 minutes at the latest. The work behind the message has to
keep running, so the message lies over the app and does not replace it.

**Why.** An upload or a map save can still succeed, so waiting saves work.
Dashboard edits cannot be saved by the old version once its table has a new
name, so waiting would only keep people on a screen that never changes.

| Also considered | Why not |
| --- | --- |
| Reload whatever is open | Breaks off uploads that would have finished |
| Also wait for unsaved edits on a dashboard | They can never be saved, so the page would never recover by itself |

**Recommendation followed:** yes, and added that waiting counts as tries.

**Affects.** The notice people get before the rename must say, in plain words,
to save open dashboards first.

**To change it.** One condition in one place.

### PX56. What counts as being updated (2026-12-26)

**Question.** Which errors make the app say that it is being updated?

**Chosen.** Only the answer that the main table does not exist. Lost
connections, missing permission and other missing tables or functions keep
today's behavior.

**Why.** The message covers the whole app. One small missing table, or a mistake
in one function, must not hide everything else for half an hour. The rename is
the case this is built for.

| Also considered | Why not |
| --- | --- |
| Any missing table or database function | One small gap would cover the whole app |

**Recommendation followed:** yes.

**Affects.** Smaller updates are still announced by the "Update available"
notification.

**To change it.** Add names to one check.

### PX57. The update message in the desktop app (2026-12-26)

**Question.** Does the desktop app show the message too? Reloading cannot bring
it a newer version.

**Chosen.** No. It keeps today's error screen, with "Try again" and "Go home".

**Why.** "The page will reload by itself when it's ready" would not be true
there. The desktop app is not released yet, at version 0.0.0, so nobody depends
on it.

| Also considered | Why not |
| --- | --- |
| It shows the message too | Promises something that cannot happen |

**Recommendation followed:** yes.

**Affects.** Before the desktop app is released it needs its own message, one
that asks people to install the new version.

**To change it.** One condition.

### PX95. A map that cannot be saved while the app waits for an update (2026-12-26)

**Question.** While the app waits for an update, it does not reload over a map
that is not saved yet (PX55). A map whose save has failed, for example because
someone else changed it, is not saved again by itself. It holds every try, so
people read "The page will reload by itself" for 30 minutes before "Try again"
appears. Is that acceptable?

**Chosen.** No, the button comes earlier. If something in the page still holds
the reload at the tenth try, about 9 minutes after the message appeared, the
screen changes to "This is taking longer than usual. You can try again now, or
come back later." with "Try again". The automatic tries go on behind it, up to
30 in all, so the page still reloads by itself if the work finishes. "Try again"
lets the browser ask first, so nothing is thrown away unasked. This goes for
everything that holds the reload: a map, an upload and a file being converted.
When nothing holds it, all stays as it was: a reload every minute, and the
button after 30 tries.

**Why.** More waiting does not save a map whose save has failed. The map and its
own buttons lie behind the message, and nothing starts the save again. If
someone else changed the map, the map itself already advises to reload. The
other 20 minutes would only keep people from their work, under a sentence that
is not true for them. The update should take about 5 to 10 minutes, so "longer
than usual" is true by then. It is also worth doing now: tabs that are open
during the rename run the version released at least two weeks before it, so a
later correction would need its own release well ahead of the rename.

| Also considered | Why not |
| --- | --- |
| Keep the full 30 tries (recommended) | It keeps the edits until the person chooses, but so does an earlier button. The extra 20 minutes save nothing once the save has failed |
| Stop holding the reload for a map that cannot be saved, so that the browser asks sooner | The question would appear without anyone having pressed something, and the page stands still until it is answered. The wait would also have to know why a map was not saved |
| Reload over such a map without asking | The edits would be gone without a word |
| Add a sentence that says what the page is waiting for | One more text in every language, for a rare case. The browser's own question already warns before anything is lost |

**Recommendation followed:** in part, the edits still stay until the person
chooses, but the button comes after about 9 minutes instead of 30.

**Affects.** The update screen can show the button while the page still reloads
by itself. People with a long upload see the button too, and the browser asks
before the upload is broken off. Edits to a map whose save failed are lost once
the person agrees to reload. It completes PX55, and the texts stay the same.

**To change it.** One number. With 30, the button comes only at the end. For the
rename, that has to be live two weeks before it.

### PX96. A second tab that is still open when the app updates itself (2026-12-26)

**Question.** To get past an update, a tab removes the copy of the app that the
browser has saved, and all tabs share that copy. Another tab may still run the
old version. If it then goes offline, it can no longer open a part of the app
that it has not loaded yet. Is that acceptable, also for someone with unsaved
work in that tab?

**Chosen.** Yes. It is accepted and written down with the description of how
updates work. Nothing changes in what is removed or when a tab reloads.

**Why.** Keeping the old files would save hardly any work. The screen that is
open keeps what is on it, except in the rare case under "Affects". Edits to a
map can still be saved from there once the connection is back. Edits to a
dashboard cannot be saved by the old version after the rename, with or without
the old files, which is why the notice before the update asks people to save
first (PX55). The limit is also not new: when someone accepts an ordinary update
in one tab, the new version already clears old files that other tabs may still
need. It takes a rare mix to notice it: two tabs, a renamed main table, no
connection, and a part of the app that was not opened before.

| Also considered | Why not |
| --- | --- |
| Keep the old files for tabs that are still open | Every version would need its own stored copy and a rule for when to delete it, in this change and in the rename. It would rescue hardly any unsaved work |
| Remove only the background program that serves the saved copy, and leave the files | It helps for about a minute. Then the new version stores its own copy and clears the old files |
| Reload the other tabs at the same time | It would break off imports and uploads there, which an update must not do |

**Recommendation followed:** yes.

**Affects.** Offline, a tab on the old version can show "Something went wrong"
when it opens a part of the app for the first time. If that part belongs to the
open screen, the error can take the place of the screen, and edits that were not
saved are gone. From the first automatic reload until the new version has stored
its own copy, Avandar also does not open offline in that browser.

**To change it.** The cheapest step is one more sentence in the notice before
the rename: close other Avandar tabs. Keeping the old files is a larger change,
and has to be live two weeks before the rename.

## 2. Background technical context

```text
shared/platform/
└── isDesktop.ts
src/
├── main.tsx
├── config/
│   └── AvaQueryClient.ts               (changed)
├── utils/
│   └── RouteMiddleware.ts              (changed)
├── routes/
│   └── __root.tsx                      (changed)
├── lib/offline/
│   ├── AppUpdateWait/                  (new)
│   └── registerOfflineServiceWorker/   (changed)
├── clients/dashboards/
│   └── DashboardClient/                (changed)
├── components/
│   ├── AppErrorBoundary/               (changed)
│   └── RouteLoadErrorView/             (changed)
└── views/GisApp/
    └── useAvaMapEditor/                (changed)
tests/e2e/helpers/
└── ReleasableApp.ts                    (new)
```

<small>

| Unit | What it is |
| --- | --- |
| `isDesktop.ts` | Reports whether the app is running inside the desktop shell rather than a web browser. Called by `isAppUpdateWaitEnabled` to disable browser update waits<sup> G9</sup> in desktop builds. |
| `main.tsx` | The browser entry point that mounts React and boots app-wide services. Calls `registerOfflineServiceWorker` at module load before the router renders. |
| `AvaQueryClient.ts` | The shared TanStack Query client for all cached data fetches and mutations. Its `QueryCache` and `MutationCache` error callbacks feed update detection in the background. |
| `RouteMiddleware.ts` | Route guards that check a signed-in user's workspace permissions before opening a page. Redirects unauthorized users to the workspace's access-denied route unless `AppUpdateWait.assertNotUpdating()` throws because the main table<sup> G2</sup> is missing. |
| `__root.tsx` | The top-level TanStack Router route that wraps every page in `AvandarAppProvider`. Mounts `AppUpdateScreen` beside `<Outlet />` so active pages stay mounted behind the update overlay. |
| `AppUpdateWait` | The per-tab state machine that coordinates update detection, retry timing, reload holds, and post-reload verification. Stores retry counts in `sessionStorage` through `SavedWait` and drives `AppUpdateScreen`. |
| `registerOfflineServiceWorker` | Registers the Workbox<sup>G10</sup> service worker that serves cached app files offline. Defers registration through `AppUpdateWait.runOnceOver` after an update reload until the app is healthy. |
| `DashboardClient` | Reads and writes rows of the `dashboards` table in Supabase. Reports missing-table errors to `AppUpdateWait` before rethrowing to imperative callers. |
| `AppErrorBoundary` | The top-level error boundary that catches uncaught route and chunk-load failures. Suppresses the generic error screen on direct missing-table errors and probes for an update on other non-session errors; its directory also holds `AppUpdateScreen`, which `__root.tsx` mounts. |
| `RouteLoadErrorView` | The route-level error view used by dataset, dictionary, ontology, case-type, and individual-record loaders before `AppErrorBoundary` runs. Suppresses its error callout on direct missing-table errors and probes for an update on other non-session loader failures. |
| `useAvaMapEditor` | The hook that manages saving edits and unsaved-change `beforeunload` warnings in the GIS map editor. Tracks in-flight map saves in `UploadsInProgress` so automatic update reloads wait for them to finish. |
| `ReleasableApp.ts` | A Playwright test helper that builds and serves a loopback production bundle alongside a controllable API proxy. Lets end-to-end tests exercise real Workbox<sup>G10</sup> service worker updates without modifying local Supabase. |

</small>

## 3. Shape of the solution

This section gives the end-to-end flow of an update wait<sup> G9</sup> before the five strands examine each subsystem in detail. Strands §4 through §7 form one runtime path from error detection through recovery and UI isolation, while §8 adds a standalone production-build test harness for that runtime and an independent preflight<sup>G6</sup> guard for browser tests.

A tab running an older release cannot wait for the old table name to come back when a database release has renamed it. Instead, the tab recognizes that its own client files are incompatible with the database, covers the screen so the user cannot keep issuing broken requests, lets in-flight work finish behind the overlay, and clears the stale offline copy<sup> G3</sup> on a bounded retry schedule so a reload fetches compatible app files. Once a reloaded page loads, a resume controller shared by startup service worker registration and the mounted update screen probes the `dashboards` table before allowing the offline service worker to register again, avoiding repeated precache downloads while an update is still rolling out.

```mermaid
%%{init: {'themeVariables': {'fontSize': '18px'}, 'flowchart': {'wrappingWidth': 440, 'nodeSpacing': 30, 'rankSpacing': 35}}}%%
flowchart TD
    ErrorSource["Query, route, middleware,<br/>or dashboard client hits a failure"]
    Detect["isAppUpdatingError matches missing<br/>dashboards table or probeMainTable checks it"]
    Gate["isAppUpdateWaitEnabled confirms<br/>production browser tab"]
    Store["AppUpdateWait updates tab status<br/>and persists try count in SavedWait"]
    Overlay["AppUpdateScreen covers app in<br/>dedicated portal and isolates background"]
    WorkHold["UploadsInProgress and synthetic<br/>beforeunload check hold automatic reload"]
    Cleanup["isAppReachable checks server and<br/>clearSavedAppCopy removes workers<br/>and precache"]
    Reload["window.location.reload fetches<br/>newer release"]
    Resume["createResumedWaitController probes<br/>main table and gates<br/>registerOfflineServiceWorker"]

    ErrorSource -->|"reports error or<br/>requests probe"| Detect
    Detect -->|"checks runtime"| Gate
    Gate -->|"enabled and<br/>table missing"| Store
    Store -->|"notifies<br/>AppUpdateScreen"| Overlay
    Store -->|"on 5 s then<br/>60 s timer"| WorkHold
    WorkHold -->|"no work running"| Cleanup
    WorkHold -->|"work active at try 10+<br/>(shows Try again)"| Overlay
    Cleanup -->|"reachable and<br/>cleaned"| Reload
    Reload -->|"on fresh load"| Resume
    Resume -->|"table still missing"| Store
    Resume -->|"table present and<br/>60 s quiet"| Done["Offline service<br/>worker registers"]
```

> *One error enters `AppUpdateWait`, which coordinates the full-screen overlay, reload holds, bounded cache cleanup, and post-reload verification before the offline service worker registers again.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **`SavedWait`** | `sessionStorage` helper storing the tab's reload try count across reloads. |
> | **`UploadsInProgress`** | In-memory tracker of active uploads, parquet conversions<sup> G4</sup>, and map saves. |
> | **`beforeunload`** | Browser unload event probed synthetically to detect mounted unsaved-work guards. |
> | **`registerOfflineServiceWorker`** | Startup module that installs the Workbox<sup>G10</sup> offline service worker once recovery is confirmed. |

## 4. Detecting a renamed dashboards table in production browser tabs

This strand explains how an open tab distinguishes a breaking table rename from ordinary network outages, permission refusals, and development or desktop errors. It covers the synchronous environment gate, the exact error match and deduplicated probe, and the five seams wired into update detection.

### 4.1 Development builds and desktop webviews skip breaking-update detection synchronously at startup

Update waits<sup> G9</sup> run only in production browser tabs because a local development server with a missing table indicates an unmigrated local database, and the Electrobun<sup>G1</sup> desktop app bundles its own web assets so reloading cannot fetch a newer release.

**File: `src/lib/offline/isAppUpdateWaitEnabled/isAppUpdateWaitEnabled.ts`**

```typescript {4-6}
import { isDesktop } from "$/platform/isDesktop";
import { isElectrobunPage } from "$/platform/isElectrobunPage/isElectrobunPage";

export function isAppUpdateWaitEnabled(): boolean {
  return !import.meta.env.DEV && !isDesktop() && !isElectrobunPage();
}
```

`isDesktop()` reads `window.__AVA_PLATFORM__` and `document.documentElement.dataset.avaPlatform`, and in Electrobun<sup>G1</sup> the page-visible dataset attribute is injected after `dom-ready`. Early startup queries and module-load registration checks can fail before that attribute arrives. Extracting `isElectrobunPage()` from `shared/platform/waitForPlatform/waitForPlatform.ts` lets `isAppUpdateWaitEnabled()` check `window.__electrobunWebviewId !== undefined` synchronously so early desktop errors never open the browser update overlay or send update probes.

### 4.2 Exact missing-table error checks and a shared 10-second table probe separate breaking releases from ordinary errors

Treating every HTTP or PostgREST<sup>G5</sup> failure as an app update would hide ordinary outages and application bugs behind an update screen. Detection therefore matches only the two exact error shapes Postgres and PostgREST return when the main table<sup> G2</sup> is missing.

**File: `src/lib/offline/isAppUpdatingError/isAppUpdatingError.ts`**

```typescript {1-2,7-15}
export const MAIN_TABLE_NAME =
  "dashboards" satisfies keyof Database["public"]["Tables"];

export function isAppUpdatingError(error: unknown): boolean {
  try {
    ...
    return (
      ((error.code === "PGRST205" &&
        error.message ===
          `Could not find the table 'public.${MAIN_TABLE_NAME}' in the schema cache`) ||
        (error.code === "42P01" &&
          error.message ===
            `relation "public.${MAIN_TABLE_NAME}" does not exist`)) &&
      isAppUpdateWaitEnabled()
    );
  } catch {
    return false;
  }
}
```

The `try`/`catch` guards against proxy or custom error objects whose property getters throw. Checking `isAppUpdateWaitEnabled()` inside `isAppUpdatingError()` ensures every caller that checks an error receives `false` in development and desktop runtimes without repeating the guard.

Because a release that renames `dashboards` often renames columns, subscription limits, or app role names at the same time, an open tab frequently hits a secondary error before it ever queries `dashboards`. To catch those cases without misclassifying ordinary failures, `probeMainTable()` issues a single shared compatibility read against `MAIN_TABLE_NAME`.

**File: `src/lib/offline/AppUpdateWait/probeMainTable.ts`**

```typescript {5-18,24-26,31-35,37-40}
async function _runProbeRequest(
  options: Readonly<{ signal: AbortSignal; isTimedOut: () => boolean }>,
): Promise<MainTableProbeResult> {
  try {
    await AvaSupabase.db()
      .from(MAIN_TABLE_NAME)
      .select("id")
      .limit(1)
      .abortSignal(options.signal)
      .throwOnError();
    return options.isTimedOut()
      ? { kind: "inconclusive" }
      : { kind: "present" };
  } catch (error) {
    if (!options.isTimedOut() && isAppUpdatingError(error)) {
      return { kind: "missing", error };
    }
    return { kind: "inconclusive" };
  }
}

export function probeMainTable(): Promise<MainTableProbeResult> {
  ...
  if (activeProbe !== undefined) {
    return activeProbe;
  }
  ...
  activeProbe = Promise.race([
    request,
    new Promise<MainTableProbeResult>((resolve) => {
      timeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
        resolve({ kind: "inconclusive" });
      }, 10_000);
    }),
  ]).finally(() => {
    clearTimeout(timeout);
    activeProbe = undefined;
  });
  return activeProbe;
}
```

`probeMainTable` relies on three constraints:

- **Why `GET` instead of `HEAD`:** Supabase JS does not populate an error body on a `HEAD` request, so `isAppUpdatingError` could not read `code` and `message` without a `GET` (`select("id").limit(1)`).
- **In-flight deduplication via `activeProbe`:** When multiple queries or route boundaries fail together during a release, they await the same promise instead of firing a burst of probe requests.
- **Three-way `MainTableProbeResult`:** Network failures, HTTP 500s, synchronous query-builder throws, and 10-second aborts all return `{ kind: "inconclusive" }` rather than `"present"` or `"missing"`, so a hung network never triggers a false update screen and never prematurely convinces a resumed wait<sup> G8</sup> that the update is over.

### 4.3 Five error-handling entry points start reload recovery before stale-client errors reach the user

Errors in Avandar surface through different layers depending on whether a user is navigating, background-fetching, running a route loader, checking permissions, or executing an imperative dashboard save. Five seams connect those failure paths to `AppUpdateWait`:

| Seam | Direct missing-table handling | Secondary failure probing | Reason the seam is needed separately |
| --- | --- | --- | --- |
| `AvaQueryClient` (`QueryCache` and `MutationCache` `onError`) | Calls `AppUpdateWait.reportError(error)` | Probes via `checkForUpdate()` on `ZodError` or schema-mismatch error codes (`PGRST204` missing column in schema cache, `42703` undefined column, `22P02` invalid input or enum value) | Background refetches and mutations can fail while keeping cached screen data visible, so they never reach a router error boundary. |
| `AppErrorBoundary` | Calls `reportError(error)` and returns `null` so `GenericError` does not flash behind the overlay | Probes via `checkForUpdate()` on non-session, non-update errors | Catches route errors and stale JS chunk load failures (when hosting rewrites an unknown chunk URL to `index.html`). |
| `RouteLoadErrorView` | Calls `reportError(error)` and returns `null` so the error callout is suppressed | Probes via `checkForUpdate()` on non-session, non-update errors | Route-specific loader error boundaries (datasets, dictionaries, ontology, case types, and individual records) intercept errors before `AppErrorBoundary`. |
| `RouteMiddleware._checkUserPermissions` | Calls `await AppUpdateWait.assertNotUpdating()` right before redirecting to `/$workspaceSlug/access-denied` | Throws the missing-table error if `probeMainTable()` returns `"missing"` | A release that renames app roles can cause `rolesMatrixHasPermission` and `canAccessResource` to return false for a legitimate user; throwing routes the error to the route's error boundary (`RouteLoadErrorView` or `AppErrorBoundary`) instead of a false access-denied screen. |
| `DashboardClient` and `updateDashboardRowIfUnchanged` | Wraps CRUD, custom dashboard mutations, and optimistic row updates to call `reportError(error)` before rethrowing | None (rethrows to caller) | Imperative callers such as agent dashboard loaders or direct client calls can bypass TanStack Query's cache callbacks or catch rejections locally. |

In `AvaQueryClient._isSchemaMismatchError`, inspecting `error.code` is wrapped in `try`/`catch` so a throwing property getter never breaks error reporting or triggers a spurious probe. In both `AppErrorBoundary` and `RouteLoadErrorView`, session errors are excluded from `checkForUpdate()` so invalid-token recovery runs directly without waiting on a table probe.

## 5. Retrying reloads and verifying recovery across page reloads

This strand covers the core state machine that schedules reloads, removes stale app files without harming unrelated offline caches, and verifies recovery after each reload. It follows directly from §4: once any seam confirms `MAIN_TABLE_NAME` is missing, `AppUpdateWait` owns the tab's recovery lifecycle.

### 5.1 Each tab tracks up to 30 timed reload tries in sessionStorage through a four-state machine

`AppUpdateWait` stores a four-state status machine at module scope and exposes `getStatus` and `subscribe` for React's `useSyncExternalStore`.

```mermaid
%%{init: {'wrappingWidth': 300, 'flowchart': {'nodeSpacing': 40, 'rankSpacing': 50}}}%%
stateDiagram-v2
    [*] --> idle
    idle --> waiting: reportError sees<br/>missing table and<br/>tryCount < 30
    idle --> stopped: reportError sees<br/>tryCount >= 30 or<br/>resumed probe inconclusive<br/>at count 30
    waiting --> held: automatic reload held by<br/>running work at try 10+
    waiting --> stopped: SavedWait write fails<br/>or 60 s after try 30<br/>without unload
    held --> stopped: SavedWait write fails<br/>or 60 s after try 30<br/>without unload
    held --> waiting: user clicks Try again<br/>(resets tryCount to 1)
    stopped --> waiting: user clicks Try again<br/>(resets tryCount to 1)
```

> *`AppUpdateWaitStatus` transitions between `idle`, `waiting`, `held`, and `stopped`. Clicking **Try again** always starts a fresh 30-try round from `waiting`.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **`idle`** | Normal app operation; no update dialog is shown. |
> | **`waiting`** | Update dialog is open and automatic reload retries are scheduled. |
> | **`held`** | Automatic reload is still held by running work at try 10 or later; **Try again** is shown. |
> | **`stopped`** | Automatic retries ended (try 30 exhausted or `SavedWait` write failed); **Try again** is shown. |
> | **`SavedWait`** | `sessionStorage` record persisting `tryCount` across reloads for this tab. |

Because each reload destroys in-memory JavaScript state, `SavedWait` persists `{ tryCount, lastTriedAtMs }` in `sessionStorage` under `"ava:app-update-wait"` so each browser tab tracks its own tries across reloads. `SavedWait.read()` ignores records older than `3 * 60_000 ms` (3 minutes): long enough for a reloaded page to boot and probe `dashboards`, short enough that a tab left closed or recovered earlier does not carry stale counts into a future release.

Inside a live tab that has not reloaded (for example, a backgrounded laptop tab suspended past 3 minutes while work held reload), `AppUpdateWait` keeps `activeTryCount` authoritative in memory (`activeTryCount ?? SavedWait.read()?.tryCount ?? 0`) so storage expiry never resets an ongoing wait back to zero. Conversely, if `SavedWait.saveTryCount(tryCount)` returns `false` (storage blocked or full), `_tryAutomatically` transitions immediately to `"stopped"` instead of entering an unbounded reload loop that could never count past 1.

**File: `src/lib/offline/AppUpdateWait/AppUpdateWait.ts`**

```typescript {4-8,10-22}
function _tryAutomatically(): void {
  const tryCount = (activeTryCount ?? 0) + 1;
  activeTryCount = tryCount;
  if (!SavedWait.saveTryCount(tryCount)) {
    // Without a count, reloading by itself would never end.
    _setStatus("stopped");
    return;
  }
  // Still here a minute from now means the reload was held back or failed.
  if (tryCount < MAX_TRY_COUNT) {
    _scheduleNextTry(TRY_INTERVAL_MS);
  } else {
    nextTryTimer = setTimeout(() => {
      _setStatus("stopped");
    }, TRY_INTERVAL_MS);
  }
  if (attemptInProgress) {
    if (!manualAttemptRequested) {
      _isAutomaticReloadHeld();
    }
    return;
  }
  if (!_isAutomaticReloadHeld()) {
    void _clearSavedCopyAndReload(false);
  }
}
```

The first automatic try runs after `FIRST_TRY_DELAY_MS` (`5_000 ms`) when `tryCount === 0`, and every subsequent try runs `TRY_INTERVAL_MS` (`60_000 ms`) later, up to `MAX_TRY_COUNT` (`30`). When `tryCount === 30`, the tab still executes that 30th try and gives it one final 60-second window before setting `status = "stopped"` if the page has not unloaded. If an earlier cleanup/reload attempt is still running when a tick arrives (`attemptInProgress === true`), the tick still advances `activeTryCount`, schedules the next minute, and updates `held` status at try 10 so a stalled cleanup cannot hide the **Try again** button.

### 5.2 Reachability checks and abortable cleanup clear stale app files without erasing offline models

Calling `window.location.reload()` directly fails in two opposite ways: if the browser is offline, clearing caches first strands the user on the browser's offline error page; if the browser is online, reloading without removing the old service worker and its precache lets Workbox<sup>G10</sup> serve the stale app again.

`_clearSavedCopyAndReload(manual)` runs four guarded steps, serialized by `attemptInProgress` (with `manualAttemptRequested ||= manual` so clicking **Try again** during an automatic attempt upgrades the in-flight attempt to manual):

1. **Reachability (`isAppReachable`):** Issues `fetch("/", { method: "HEAD", cache: "no-store" })` bounded by a 10-second `AbortController` timeout. Workbox's<sup>G10</sup> precache route answers `GET` requests, not `HEAD`, so this probe always hits the network and confirms the host responds `response.ok` before touching cached files.
2. **Hold check (before cleanup):** For automatic attempts, skips cleanup and reload if `_isAutomaticReloadHeld()` is true so cached files stay intact while work is running.
3. **Bounded abortable cleanup (`_waitForCleanup` -> `clearSavedAppCopy`):** Unregisters all service workers and deletes only caches whose names start with `"workbox-precache"`, leaving unrelated caches such as `"webllm/model"` untouched. Cleanup is raced against a 10-second `CLEANUP_WAIT_TIMEOUT_MS` timer that aborts an `AbortController`.
4. **Re-check and reload:** If cleanup timed out, automatic attempts abort the reload and wait for the next minute, whereas manual attempts re-check `isAppReachable()` and proceed with a best-effort reload only if the host is still reachable. Automatic attempts also re-check `_isAutomaticReloadHeld()` after cleanup in case an upload or map save began while cleanup was awaiting.

**File: `src/lib/offline/clearSavedAppCopy/clearSavedAppCopy.ts`**

```typescript {4-10,15-17,34-37}
async function _clearServiceWorkers(signal?: AbortSignal): Promise<void> {
  try {
    ...
    const registrations = await _waitUnlessAborted({
      promise: navigator.serviceWorker.getRegistrations(),
      signal,
    });
    if (signal?.aborted) {
      return;
    }
    await _waitUnlessAborted({
      promise: Promise.allSettled(
        (registrations ?? []).map((registration) => {
          return Promise.resolve().then(() => {
            if (!signal?.aborted) {
              return registration.unregister();
            }
            return undefined;
          });
        }),
      ),
      signal,
    });
  } catch {
    ...
  }
}

export async function clearSavedAppCopy(signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return;
  }
  await _clearServiceWorkers(signal);
  if (signal?.aborted) {
    return;
  }
  await _clearAppCaches(signal);
}
```

Wrapping every browser API promise in `_waitUnlessAborted` and checking `signal?.aborted` before both `unregister()` in `_clearServiceWorkers` and `caches.delete()` in `_clearAppCaches` (which follows the same pattern) closes a race: if `getRegistrations()` hangs past the 10-second timeout and resolves later after the tab goes offline, the retired cleanup stops immediately and cannot delete `"workbox-precache*"` after the timeout has already retired that attempt.

### 5.3 After a reload, one shared controller verifies the dashboards table before re-registering the offline service worker

After a tab reloads during an update, two callers need to know whether the wait is over, and they run at different times during startup: `registerOfflineServiceWorker()` runs at module evaluation in `src/main.tsx` before React mounts, while `AppUpdateScreen` calls `AppUpdateWait.resume()` inside a `useEffect` after mount. Both delegate to a single idempotent instance of `createResumedWaitController`, so one `SavedWait.read()` check governs both probing and deferred service worker registration.

```mermaid
%%{init: {'layout': 'elk'}}%%
stateDiagram-v2
    [*] --> unstarted
    unstarted --> checking: resume() or runOnceOver()<br/>finds SavedWait
    checking --> inconclusive: probeMainTable returns<br/>inconclusive<br/>(tryCount < 30)
    checking --> confirmed: probeMainTable<br/>returns present
    checking --> [*]: probeMainTable returns<br/>missing, or inconclusive<br/>at tryCount >= 30
    inconclusive --> inconclusive: 60 s minute tick<br/>increments tryCount or<br/>online event rechecks<br/>(tryCount < 30)
    inconclusive --> confirmed: recheck probe<br/>returns present
    inconclusive --> [*]: recheck probe returns<br/>missing, or inconclusive<br/>at tryCount >= 30
    confirmed --> unstarted: 60 s quiet window<br/>has elapsed (removes<br/>SavedWait and<br/>flushes callbacks)
```

> *`ResumeState` (`unstarted`, `checking`, `inconclusive`, `confirmed`) inside `createResumedWaitController` and its terminal handoffs back to `AppUpdateWait`. Offline service worker registration waits until both `confirmed` and the 60-second quiet window<sup> G7</sup> complete.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **`unstarted`** | No post-reload recovery check is active. |
> | **`checking`** | Initial `probeMainTable` request is in flight after finding a `SavedWait` record. |
> | **`inconclusive`** | Probe neither confirmed nor ruled out the update; retrying on minute ticks and `online` events. |
> | **`confirmed`** | `probeMainTable` saw `dashboards` present; waiting for the 60-second quiet window<sup> G7</sup> to finish. |
> | **`SavedWait`** | `sessionStorage` record holding `tryCount` from before the reload. |

**File: `src/lib/offline/AppUpdateWait/createResumedWaitController.ts`**

```typescript {6-17}
function _onInconclusiveProbe(context: ControllerContext): void {
  context.resumeState = "inconclusive";
  SavedWait.saveTryCount(
    context.options.getActiveTryCount() ?? SavedWait.read()?.tryCount ?? 0,
  );
  if (
    (context.options.getActiveTryCount() ?? 0) >= context.options.maxTryCount
  ) {
    _stopController(context);
    context.options.onExhausted();
    return;
  }
  if (!context.resumeOnlineListenerAttached) {
    window.addEventListener("online", context.onResumeOnline);
    context.resumeOnlineListenerAttached = true;
  }
  _ensureMinuteSchedule(context);
}
```

Two properties of this controller prevent edge-case stalls and premature precaching:

- **Decoupled minute deadlines and `online` rechecks:** `_ensureMinuteSchedule` arms a 60-second timer (`resumeRetryTimer`) that increments `activeTryCount`, persists it to `SavedWait`, and probes again. When an inconclusive probe attaches `window.addEventListener("online", ...)`, an `online` event calls `_runResumedProbe` immediately without resetting `resumeRetryTimer` and without incrementing `activeTryCount`. Flapping connectivity therefore gets prompt recovery checks without either starving the 60-second deadline or prematurely burning through the 30-try budget.
- **Two-condition gate for `registerOfflineServiceWorker`:** `registerOfflineServiceWorker()` wraps `_startServiceWorkerRegistration` in `AppUpdateWait.runOnceOver(...)`, which runs immediately when no saved wait<sup> G8</sup> exists. When a saved wait exists, `_flushRunOnceOverIfReady` runs `_startServiceWorkerRegistration` only when `status === "idle"`, `resumeState === "confirmed"` (the main table<sup> G2</sup> probe returned `"present"`), AND `runOnceOverWindowElapsed === true` (60 seconds passed without any update error). Inside `_startServiceWorkerRegistration`, an `online` listener is attached once with a `reconnectedWhileRegistering` flag (removed on `onRegisteredSW`), and `_register()` guards on `AppUpdateWait.getStatus() !== "idle"`, so a registration that fails offline retries once the browser reconnects even if the reconnect event arrives before `onRegisterError` finishes.

**Worked example (resumed wait<sup> G8</sup> reaching count 30 during an outage):**

1. **Initial state after reload (`t = 0 s`):** `sessionStorage["ava:app-update-wait"]` holds `{ tryCount: 29, lastTriedAtMs: now - 10_000 }`. `src/main.tsx` calls `registerOfflineServiceWorker()`, which calls `AppUpdateWait.runOnceOver(_startServiceWorkerRegistration)`.
2. **Resume starts (`t = 0 s`):** `_resumeController` sets `activeTryCount = 29`, sets `resumeState = "checking"`, arms `resumeRetryTimer` for `60 s`, and starts `_runResumedProbe`. Inside the same controller, `runOnceOver` queues `_startServiceWorkerRegistration` in `runOnceOverCallbacks` and arms `runOnceOverTimer` for `60 s`. When `AppUpdateScreen` mounts milliseconds later and calls `AppUpdateWait.resume()`, `resumeState !== "unstarted"` makes it a no-op.
3. **Offline probe (`t = 1 s`):** `probeMainTable()` fails with a network error and returns `{ kind: "inconclusive" }`. `_onInconclusiveProbe` sets `resumeState = "inconclusive"`, refreshes `SavedWait` with `tryCount: 29`, attaches the `online` listener, and leaves `resumeRetryTimer` intact (due at `t = 60 s`).
4. **Early reconnect (`t = 20 s`):** The browser fires `online`. `_runResumedProbe` probes immediately without changing `activeTryCount` (`29`) or resetting `resumeRetryTimer`. The API is still returning 502, so the probe is still `{ kind: "inconclusive" }`.
5. **Minute deadline (`t = 60 s`):** `_onResumeMinuteTick` (armed first inside `_resumeController`) fires first, incrementing `activeTryCount` to `30`, saving `30`, and calling `_runResumedProbe`. `runOnceOverTimer` then sets `runOnceOverWindowElapsed = true`, and `_flushRunOnceOverIfReady` returns early because `resumeState` is still `"inconclusive"`, not `"confirmed"`.
6. **Exhaustion (`t = 61 s`):** The probe returns `{ kind: "inconclusive" }`. `_onInconclusiveProbe` sees `activeTryCount (30) >= MAX_TRY_COUNT (30)`, calls `_stopController` (clearing timers, `online` listener, and `runOnceOverCallbacks`), and invokes `onExhausted()`, which sets `status = "stopped"`. `AppUpdateScreen` opens immediately with the longer-than-usual message and **Try again**, and the offline service worker is never registered.

## 6. Holding automatic reloads while uploads, parquet conversions, or map saves are active

This strand explains how the update screen lets active background work finish instead of discarding it on the 5-second or 60-second reload timer, while still offering a manual override with native browser confirmation when work takes too long.

### 6.1 Tracking active promises alongside synthetic `beforeunload` probes protects work across route unmounts

An automatic reload can lose two distinct kinds of work: asynchronous operations already running in background promises (uploads, parquet transcoding<sup> G4</sup>, or a map save flushed on unmount) and mounted editor state guarded by a `beforeunload` listener (such as an unsaved or failed map edit waiting in the map editor). Neither mechanism alone covers both, so `_isWorkStillRunning()` checks `UploadsInProgress.hasAny()` first and then dispatches a synthetic cancelable `beforeunload` event.

**File: `src/lib/offline/AppUpdateWait/AppUpdateWait.ts`**

```typescript {6-11}
function _isWorkStillRunning(): boolean {
  if (UploadsInProgress.hasAny()) {
    return true;
  }
  const event = new Event("beforeunload", { cancelable: true });
  probingWork = true;
  try {
    window.dispatchEvent(event);
  } finally {
    probingWork = false;
  }
  return event.defaultPrevented;
}
```

Setting `probingWork = true` around `window.dispatchEvent(event)` prevents `AppUpdateWait`'s own `_askWhileUploading` listener from treating a synthetic work probe as a real page unload and removing itself prematurely.

| Work source | Tracking mechanism | Survives route unmount? | Why it holds automatic reload |
| --- | --- | --- | --- |
| Original dataset file upload (`DatasetOriginalFileStorageClient.uploadOriginalFile`) | `UploadsInProgress.track(...)` | Yes | Direct or resumable storage uploads continue behind the overlay without depending on the `dashboards` table. |
| Dataset parquet upload (`startDatasetUpload`) | `UploadsInProgress.track(...)` from entry (before awaiting conversion readiness) | Yes | Tracks the full sync lifecycle, including waiting for local parquet transcoding<sup> G4</sup> to finish. |
| Background parquet transcoding<sup> G4</sup> (`runBackgroundParquetTranscoding`) | `UploadsInProgress.track(...)` plus `useImportJobsBeforeUnloadGuard` while mounted | Yes (`UploadsInProgress`) | DuckDB transcoding runs locally in the tab; tracking the promise keeps the hold active even if the workspace shell unmounts its `beforeunload` guard. |
| In-flight map save (`useMapSaveController` -> `_drainSaveQueue`) | `UploadsInProgress.track(...)` | Yes (including `useFlushMapSaveOnUnmount`) | Navigating away from the map editor unmounts `useWarnBeforeUnloadingUnsavedMap` while flushing pending edits; tracking `_drainSaveQueue` holds reload until that flush settles. |
| Unsaved or failed map edits (while map editor stays mounted) | `useWarnBeforeUnloadingUnsavedMap` (`beforeunload` guard) | No (unmount triggers flush above) | Prevents reloading before debounce fires or while a user has unresolved map save errors (non-permission failures). The update screen does not retry failed map saves. |
| Unsaved dashboard edits | Intentionally untracked | N/A | The old client cannot save to a renamed `dashboards` table, so holding reload would never let dashboard edits succeed. |

### 6.2 Held retries show Try again at try ten and preserve native leave-page confirmation on manual retry

When work holds automatic reloads, the tab still counts each scheduled minute so a permanently stuck upload or failed map save does not strand the user on a buttonless screen forever. At `activeTryCount >= HELD_TRY_COUNT` (`10`), `_isAutomaticReloadHeld()` transitions `status` from `"waiting"` to `"held"`, which swaps the dialog body to the longer-than-usual message and reveals **Try again** while automatic tries keep running through try 30.

Clicking **Try again** calls `AppUpdateWait.tryAgain()`: it stops any resumed controller, resets `activeTryCount = 1`, saves `1` in `SavedWait`, switches `status` back to `"waiting"`, schedules the next automatic try in 60 seconds, and calls `_clearSavedCopyAndReload(true)`. Before calling `window.location.reload()`, `_clearSavedCopyAndReload(true)` attaches `_askWhileUploading` to `window`'s `beforeunload` event. When the browser starts reloading, `_askWhileUploading` calls `event.preventDefault()` if `UploadsInProgress.hasAny()` is true (alongside any mounted `beforeunload` guards for conversions or unsaved maps), triggering the browser's native leave-page confirmation.

**Worked example (held upload -> try 10 -> manual Try again -> Stay):**

1. **`t = 0 s`:** A dataset upload is active (`UploadsInProgress.hasAny() === true`) when a background query hits `PGRST205` on `public.dashboards`. `_reportError` sets `activeTryCount = 0`, `status = "waiting"`, and arms a `5 s` timer.
2. **Tries 1 to 9 (`t = 5 s` to `t = 485 s`):** Each `_tryAutomatically` tick increments `activeTryCount` (`1..9`), persists it to `SavedWait`, schedules the next try in `60 s`, sees `_isAutomaticReloadHeld() === true`, and skips cleanup and reload. `status` stays `"waiting"` (no **Try again** button).
3. **Try 10 (`t = 545 s`, ~9 min 5 s):** `activeTryCount` reaches `10`. `_isAutomaticReloadHeld()` sees `10 >= HELD_TRY_COUNT` and sets `status = "held"`. `AppUpdateScreen` updates its text and shows **Try again**. Automatic tries remain scheduled for tries 11..30.
4. **Manual retry (`t = 550 s`):** The user clicks **Try again**. `tryAgain()` sets `activeTryCount = 1`, saves `1`, sets `status = "waiting"`, arms a `60 s` timer, checks `isAppReachable()`, clears stale workers/precaches, attaches `_askWhileUploading`, and calls `window.location.reload()`.
5. **User chooses Stay:** The browser shows its native confirmation dialog because `_askWhileUploading` prevented unload while the upload is running. Choosing **Stay** keeps the page open at `status = "waiting"` with a fresh count (`activeTryCount = 1`) and the next automatic check scheduled 60 seconds later. Once the upload settles, the next automatic tick sees `_isAutomaticReloadHeld() === false` and reloads cleanly.

## 7. Isolating the full-screen update dialog above the mounted app

This strand explains how `AppUpdateScreen` keeps background work mounted while preventing pointer clicks, keyboard focus, hotkeys, and Escape presses from interacting with anything underneath.

### 7.1 Mounting `AppUpdateScreen` at root above notifications preserves ongoing work behind the overlay

`AppUpdateScreen` mounts inside `AvandarAppProvider` as a sibling of `<Outlet />` in `src/routes/__root.tsx`, rather than replacing `<Outlet />`. Keeping `<Outlet />` mounted allows active map editors, dataset transcoding jobs, and mounted `beforeunload` guards to stay alive while the update overlay covers the viewport.

To prevent Mantine toast notifications or open modals from painting over the update dialog, `src/config/Theme/Theme.constants.ts` adds `APP_UPDATE_Z_INDEX = NOTIFICATIONS_Z_INDEX + 1` (`10_001`) and exports it through `Theme.ts` and `index.ts`. `AppUpdateScreen` renders a full-screen Mantine `Modal.Root` at `zIndex={APP_UPDATE_Z_INDEX}` with `closeOnEscape={false}`, `closeOnClickOutside={false}`, and `transitionProps={{ duration: 0 }}`.

`AppUpdateStatusBody` renders the three user-visible copy strings (and reuses the existing **Try again** label) through Lingui `<Trans>` macros, translated across all eight locale catalogs (`en`, `ar`, `es`, `fr`, `pt`, `sw`, `zh-Hans`, `zh-Hant`):

- Heading: **Avandar is being updated**
- Status when `waiting`: **This usually takes a few minutes. The page will reload by itself when it's ready.** (no button, no countdown timer)
- Status when `held` or `stopped`: **This is taking longer than usual. You can try again now, or come back later.** with the **Try again** button

### 7.2 Dedicated portal, `inert` sibling tracking, focus redirection, and hotkey suppression block background interaction

Keeping the app mounted beneath a full-screen modal creates four interaction leaks that Mantine's default `Modal` does not close on its own:

1. **Shared Mantine portal container:** By default Mantine mounts all modals into one shared portal node under `document.body`. Passing `portalProps={{ reuseTargetNode: false }}` places `AppUpdateScreen` in its own direct child of `document.body`, so marking every other `document.body` child `inert` disables other open Mantine modals without inerting `AppUpdateScreen` itself.
2. **Late-mounted portals and same-task autofocus:** Background work finishing behind the overlay can open a new modal or toast portal after `AppUpdateScreen` opened. `useAppUpdateDialogIsolation` runs a `MutationObserver` on `document.body` (`childList: true`) to mark newly added siblings `inert`. Because `MutationObserver` callbacks run in a microtask after synchronous script execution, a newly appended element focused in the same task can briefly receive focus before the observer runs; a capture-phase `focusin` listener catches any focus landing outside `dialog`, synchronously re-runs `syncBodySiblings()`, and redirects focus back to `dialog`.
3. **Preserving pre-existing `inert` state:** `_markBackgroundInert` records only nodes whose `inert` property it flipped from `false` to `true` in a `changed` `Set`, so cleanup restores only those nodes and never un-inerts elements that were already `inert`.
4. **Global hotkeys and Mantine Escape handlers:** Hooks such as Mantine's `useHotkeys` listen on `document` or `window`, and underlying Mantine modals listen for `Escape` in capture phase. `_suppressDocumentHotkeys` attaches a bubble-phase `keydown` listener on `document.body` that calls `event.stopPropagation()` for every key except `Tab` (so keyboard users can still reach **Try again**, and `Enter`/`Space` still activate it before bubbling past `document.body`), while `data-mantine-stop-propagation="true"` on `Modal.Content` tells Mantine's capture-phase Escape handlers on hidden modals to ignore the event. Clicking **Try again** also moves focus synchronously onto `dialogNode` (`tabIndex={-1}`) before the button unmounts on the transition back to `"waiting"`, preventing focus from escaping to `document.body`.

**File: `src/components/AppErrorBoundary/AppUpdateScreen/useAppUpdateDialogIsolation.ts`**

```typescript {3-13,18-23}
function _markBackgroundInert(dialog: HTMLElement): () => void {
  ...
  const onFocusIn = (event: FocusEvent) => {
    if (
      !dialog.isConnected ||
      (event.target instanceof Node && dialog.contains(event.target))
    ) {
      return;
    }
    syncBodySiblings();
    dialog.focus({ preventScroll: true });
  };
  document.addEventListener("focusin", onFocusIn, true);
  ...
}

function _suppressDocumentHotkeys(): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Tab") {
      event.stopPropagation();
    }
  };
  document.body.addEventListener("keydown", onKeyDown);
  ...
}
```

## 8. Testing real service worker updates with a loopback production build and rejecting non-local Supabase URLs in E2E config

This strand covers the end-to-end verification harness built for real Workbox<sup>G10</sup> service worker updates and an independent E2E preflight<sup>G6</sup> guard that shipped on the same branch.

### 8.1 `ReleasableApp` and `createReleasableApiServer` exercise real Workbox precaching and schema renames without touching the database

Vite's development server neither registers the PWA service worker nor enables `isAppUpdateWaitEnabled()`. Testing real Workbox<sup>G10</sup> precache cleanup, `HEAD /` reachability, and post-reload service worker re-registration therefore requires a production bundle served over HTTP alongside a controllable API.

`tests/e2e/helpers/ReleasableApp.ts` builds an isolated bundle into a temporary directory using `vite build --mode development` with `NODE_ENV=production`, `VITE_APP_URL=http://127.0.0.1:48730`, and `VITE_SUPABASE_API_URL=http://127.0.0.1:48731`. Using `--mode development` keeps the build from reading `.env.production` (which may hold a remote project URL), while `NODE_ENV=production` overrides Playwright's `NODE_ENV=test` so `import.meta.env.DEV` compiles to `false` (allowing `registerOfflineServiceWorker` and `isAppUpdateWaitEnabled` to run in the built app alongside the `sw.js` emitted by VitePWA during `vite build`).

At runtime, `ReleasableApp` serves two switchable states from loopback ports `48730` (app) and `48731` (API proxy):

- **App release toggle (`"installed"` vs `"newer"`):** In `"newer"` mode, `index.html` gains `data-release="newer"` on `<html>` and `sw.js` replaces the `index.html` precache revision with `"newer-release-index"`. Non-file paths fall back to `index.html`, matching production hosting rewrites.
- **API main-table toggle (`"present"`, `"missing"`, `"unreachable"`):** `createReleasableApiServer` validates that `upstreamUrl` is an HTTP or HTTPS loopback address (`127.0.0.1`, `localhost`, or `[::1]`) and rejects cross-origin absolute request targets with HTTP 400. In `"unreachable"` mode, requests to `/rest/v1/dashboards` destroy the socket. In `"missing"` mode, non-`OPTIONS` requests to `/rest/v1/dashboards` return HTTP 404 with the exact `PGRST205` JSON payload, while other `/rest/v1/*` requests forward with `accept-encoding: identity` and rewrite `"max_shareable_dashboards_allowed"` and `"dashboards"` in the response body so the running app hits real schema and role mismatches first, without mutating the local Supabase database.

`tests/e2e/app-update-wait.spec.ts` runs four browser tests against `ReleasableApp`:

1. **Visitor tab:** Verifies that an unrelated Cache Storage entry (`"webllm/model"`) survives reload cleanup, stale service workers and `workbox-precache*` are cleared during retries, the tab lands on `data-release="newer"`, and the service worker re-registers and reaches `"activated"` after one quiet minute<sup> G7</sup>. On WebKit, headless ephemeral contexts can drop Cache Storage across reloads, so this test uses a disposable `launchPersistentContext` profile.
2. **Signed-in Dashboards navigation:** Signs in, ages cached query data past stale time, switches the main table<sup> G2</sup> to `"missing"`, navigates to `/<workspaceSlug>/dashboards`, and verifies automatic recovery onto the newer release.
3. **Network failure:** Switches the main table<sup> G2</sup> to `"unreachable"` and confirms **Something went wrong** appears with zero update dialogs.
4. **Signed-in case-type navigation:** Inserts a disposable case type, holds a background `workspace_memberships` refetch until click, triggers `"missing"` during navigation, verifies the update screen appears while any underlying `RouteLoadErrorView` fallback stays inert (`body > :not([inert])`), and recovers onto `"newer"`.

### 8.2 `E2EPreflight` rejects non-local Supabase URLs before Playwright starts any server

This change is independent of the update-wait runtime and is included here because it shipped on the same branch as a safety guard for browser tests. `E2EPreflight.assertLocalSupabaseEnv()` in `tests/e2e/setup/E2EPreflight.ts` runs synchronously in `playwright.config.ts` immediately after `dotenv.config` loads `.env.development`, before any probes, `webServer` startup, or worker fixtures execute. If either `VITE_SUPABASE_API_URL` or `SUPABASE_URL` is set to a URL whose protocol is not `http:`/`https:` or whose hostname is not `127.0.0.1`, `localhost`, or `[::1]`, Playwright aborts immediately with an error rather than sending E2E traffic to a remote Supabase project.

## 9. Interface changes

This change adds one user-visible surface: the full-screen **Avandar is being updated** dialog (`AppUpdateScreen`), rendered at `APP_UPDATE_Z_INDEX` (`10_001`) above all app screens, modals, and toasts. It has two visual states.

![The full-screen Avandar is being updated dialog in its waiting state, showing the heading Avandar is being updated (A) and the status message This usually takes a few minutes. The page will reload by itself when it's ready. (B), with no button](2026-12-26_m02-waits-out-update-assets/01-update-screen-waiting.png)

> *Figure 1. `AppUpdateScreen` in the `waiting` state, captured from a production build after `/rest/v1/dashboards` returned `PGRST205`. No countdown timer or button appears while automatic retries are unheld and below the 30-try limit.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | Dialog title (`Modal.Title`): **Avandar is being updated**. |
> | **B** | Live status message (`role="status"`): **This usually takes a few minutes. The page will reload by itself when it's ready.** |

![The full-screen Avandar is being updated dialog in its held or stopped state, showing the heading Avandar is being updated (A), the longer-than-usual status message (B), and the Try again button (C)](2026-12-26_m02-waits-out-update-assets/02-update-screen-try-again.png)

> *Figure 2. `AppUpdateScreen` in the `stopped` state (identical layout to `held`), captured from a production build with `SavedWait` at try 30. The **Try again** button starts a fresh 30-try round and runs a manual reload.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | Dialog title (`Modal.Title`): **Avandar is being updated**. |
> | **B** | Live status message (`role="status"`): **This is taking longer than usual. You can try again now, or come back later.** |
> | **C** | **Try again** button, which resets `activeTryCount` to `1`, returns the dialog to the `waiting` state, and triggers a manual reload with native leave-page confirmation if work is still running. |

## 10. Decisions

- **Show plain status copy with no countdown timer on the update screen.** Rejected: displaying a ticking seconds countdown until the next retry. A countdown implies a predictable completion time and produces jarring resets whenever reloads are held by active work or retries fail. Evidence that would reverse this: user feedback showing people close tabs during 60-second waits because they assume the page is frozen.
- **Retry automatically after 5 seconds, then every 60 seconds up to 30 tries, showing Try again at try 10 when work holds reload while continuing automatic tries through 30.** Rejected: immediate reload loops, unbounded retries, or halting automatic tries at try 10. Five seconds recovers quickly when new files are already live; 30 minutes caps background traffic on abandoned tabs; exposing **Try again** at ~9 minutes gives users with long-running uploads or failed map saves an explicit exit without giving up on automatic reload once work finishes. Evidence that would reverse this: deployment windows regularly exceeding 30 minutes or telemetry showing unnecessary reload traffic.
- **Hold automatic reloads for file uploads, background parquet conversions<sup> G4</sup>, and in-flight or unsaved map edits, while allowing reload over unsaved dashboard edits.** Rejected: holding reload for unsaved dashboard edits, or reloading unconditionally over all in-flight work. Storage uploads, local DuckDB conversions, and map saves can still complete behind the overlay, whereas the old client cannot write dashboard edits to a renamed `dashboards` table. Evidence that would reverse this: persisting unsaved dashboard edits in a client-side draft store that migrates across releases.
- **Trigger the update dialog and reload retries only on the missing `dashboards` table error (`PGRST205` or `42P01`), probing the table when secondary failures occur first.** Rejected: treating any network error or PostgREST<sup>G5</sup> failure as an app update. Ordinary outages, permissions errors, and bugs must keep their normal error screens so problems are not disguised as updates. Evidence that would reverse this: a future breaking release that changes auth or edge-function contracts without renaming the main table<sup> G2</sup>.
- **Exclude development builds and Electrobun<sup>G1</sup> desktop pages synchronously via `isAppUpdateWaitEnabled` and `isElectrobunPage`.** Rejected: enabling update waits<sup> G9</sup> in desktop or awaiting `waitForPlatform()` asynchronously. The desktop shell ships bundled web files so reloading cannot fetch a newer release, early startup failures occur before Electrobun's `dom-ready` platform attribute is injected, and a missing table in development means the local database is behind. Evidence that would reverse this: adding over-the-air web-bundle reloads to the desktop app.
- **Unregister all service workers and delete `workbox-precache*` caches on the origin while keeping other caches such as `webllm/model`.** Rejected: clearing all browser storage or leaving the old precache intact. Clearing all storage would destroy large downloaded offline chat models, while leaving `workbox-precache*` serves the old bundle after reload. The accepted trade-off is cross-tab: another old tab on the same origin that goes offline cannot load uncached code chunks until the new offline copy<sup> G3</sup> installs. Evidence that would reverse this: multi-tab offline workflows that cannot tolerate shared origin cache invalidation during a release.
- **Defer offline service worker re-registration until a reloaded tab confirms the `dashboards` table is present and runs for 60 seconds without update errors.** Rejected: registering the service worker immediately on every reloaded try. Immediate registration would re-download the precache on each retry only for the next attempt to delete it. Evidence that would reverse this: a caching strategy that reuses precached assets across retries without re-downloading.
- **Isolate `AppUpdateScreen` using a dedicated Mantine portal, `inert` body sibling tracking, capture-phase `focusin`, bubble-phase `document.body` hotkey suppression, and `data-mantine-stop-propagation`.** Rejected: sharing Mantine's default portal container and relying only on Mantine's `FocusTrap`. Background components stay mounted behind the overlay and can already hold open Mantine modals, mount late portals, or listen for global hotkeys and capture-phase Escape events. Evidence that would reverse this: Mantine moving modals onto native top-layer `<dialog>` isolation that blocks global `useHotkeys` and sibling Escape listeners.
- **Reject non-loopback `VITE_SUPABASE_API_URL` and `SUPABASE_URL` values synchronously in `E2EPreflight.assertLocalSupabaseEnv` before Playwright runs probes or starts servers.** Rejected: letting Playwright's config-time Supabase probes, `webServer` startup, `globalSetup`, and worker fixtures run against a remote URL, or relying only on `createReleasableApiServer`'s independent loopback check (which covers only specs that use `ReleasableApp`). Failing during `playwright.config.ts` evaluation stops accidental E2E traffic from reaching a remote or production Supabase project across the whole test suite; whether this guard stays in this branch or moves to a separate pull request is open in §12. Evidence that would reverse this: adding an explicit opt-in staging E2E target.

## 11. Deliberately not handled

- **Cross-tab offline availability during an active update:** Because Cache Storage and service workers are shared per origin, clearing `workbox-precache*` on the first automatic reload prevents this browser from opening Avandar offline until the new service worker installs after the 60-second quiet window<sup> G7</sup>, and prevents another already-open offline tab from loading uncached lazy chunks.
- **Automatic retry of failed map saves:** A mounted map editor with a non-permission save failure keeps its `beforeunload` guard active, which holds automatic reload until try 10 exposes **Try again** (and through try 30). The update screen does not retry the failed map save itself.
- **Preserving unsaved dashboard edits across a table rename:** Unsaved dashboard edits do not register a `beforeunload` guard or hold automatic reload because the older client cannot save them to the renamed table.
- **Desktop app updates:** Electrobun<sup>G1</sup> pages skip update-wait detection and probing; delivering newer desktop builds remains outside browser reload recovery.
- **Live HTTPS upstream verification for `createReleasableApiServer`:** Loopback HTTPS transport and agent selection are verified in unit tests with a stubbed transport (`createReleasableApiServer.test.ts`), not against a live local TLS-terminating Supabase instance.
- **Full E2E and database test suites:** Only `tests/e2e/app-update-wait.spec.ts` (4 of 4 in Chromium, Firefox, and WebKit) and the targeted unit/integration suites were run for this change; the full E2E suite and database suite were not run.

## 12. Open questions

This choice is not settled. Merging this change as it is chooses the option marked "No action required".

1. **Should the unrelated Playwright check that rejects non-local Supabase URLs stay in this branch or be split into a separate pull request?**
   - **Recommendation:** Keep `E2EPreflight.assertLocalSupabaseEnv` (`tests/e2e/setup/E2EPreflight.ts`) and its call in `playwright.config.ts` in this branch. The guard adds 29 lines with no production runtime effect, every local and CI Playwright run already starts a local Supabase stack via `supabase start`, and keeping it blocks config-time REST probes, Edge Functions checks, and destructive E2E worker setup from reaching a remote Supabase project without adding a second pull request cycle.
     - **No action required.** The branch already calls `E2EPreflight.assertLocalSupabaseEnv()` synchronously in `playwright.config.ts` right after loading `.env.development`.
   - **Alternative:** Split `E2EPreflight.assertLocalSupabaseEnv` and its `playwright.config.ts` call into a separate pull request so this branch ships only the update wait<sup> G9</sup> feature and its own test harness. `createReleasableApiServer` already rejects non-loopback `upstreamUrl` values on its own, so `tests/e2e/app-update-wait.spec.ts` remains protected, and splitting lets the shared Playwright guard be reviewed, unit-tested (it currently has no unit tests), and reverted independently.
     - **Required before merging:** The author removes `assertLocalSupabaseEnv` and `LOOPBACK_HOSTNAMES` from `tests/e2e/setup/E2EPreflight.ts` and deletes the `E2EPreflight.assertLocalSupabaseEnv();` line from `playwright.config.ts`.
     - **Required after merging:** The author opens a separate pull request for the Playwright loopback Supabase preflight<sup>G6</sup> check if it is still wanted.

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Confirm `ava supabase status` reports this worktree's own local Supabase project, running `ava supabase switch` first if it does not. Confirm local Supabase is running and that ports `48730`, `48731`, the E2E Vite port (`AVA_VITE_DEV_PORT` in `.env.development`, default `5173`), and its captcha port (`+1`) are free:

   ```sh
   ava supabase status
   lsof -ti:48730,48731,5173,5174
   ```

2. Run the production-build end-to-end browser spec, which starts `ReleasableApp` against local Supabase without modifying the database:

   ```sh
   pnpm test:e2e app-update-wait.spec.ts
   ```

   Confirm all 4 tests pass:
   - The visitor test keeps `"webllm/model"` in Cache Storage across retries, clears service workers and `workbox-precache*` during retries, lands on `data-release="newer"`, and re-activates the service worker after one quiet minute<sup> G7</sup>.
   - The signed-in Dashboards test waits out the missing table and loads **Create a dashboard** on the newer release.
   - The unreachable network test displays **Something went wrong** and does not open the update screen.
   - The signed-in case-type test shows **Avandar is being updated** while any underlying route-load fallback stays inert, then recovers onto the newer release.

3. Run the unit and integration suites covering detection, retries, held reloads, resumed waits<sup> G8</sup>, dialog isolation, route/client hooks, and the loopback API proxy:

   ```sh
   pnpm test:frontend \
     src/lib/offline/isAppUpdatingError/isAppUpdatingError.test.ts \
     src/lib/offline/isAppUpdateWaitEnabled/isAppUpdateWaitEnabled.test.tsx \
     src/lib/offline/clearSavedAppCopy/clearSavedAppCopy.test.ts \
     src/lib/offline/UploadsInProgress/UploadsInProgress.test.ts \
     src/lib/offline/AppUpdateWait/__tests__/AppUpdateWait.test.ts \
     src/lib/offline/AppUpdateWait/__tests__/AppUpdateWait.held.test.ts \
     src/lib/offline/AppUpdateWait/__tests__/AppUpdateWait.resume.test.ts \
     src/lib/offline/AppUpdateWait/__tests__/AppUpdateWait.retries.test.ts \
     src/lib/offline/registerOfflineServiceWorker/registerOfflineServiceWorker.test.ts \
     src/components/AppErrorBoundary/AppErrorBoundary.test.tsx \
     src/components/AppErrorBoundary/AppUpdateScreen/AppUpdateScreen.test.tsx \
     src/components/RouteLoadErrorView/RouteLoadErrorView.test.tsx \
     src/config/AvaQueryClient.test.ts \
     src/utils/RouteMiddleware.test.ts \
     src/clients/dashboards/DashboardClient/__tests__/DashboardClient.updateWait.test.ts \
     src/clients/datasets/LocalDatasetClient/runBackgroundParquetTranscoding.test.ts \
     src/clients/datasets/__tests__/conversionUnloadHold.integration.test.tsx \
     src/views/GisApp/useAvaMapEditor/__tests__/useAvaMapEditor.unloadWarning.test.ts \
     shared/platform/isElectrobunPage/isElectrobunPage.test.tsx \
     tests/e2e/helpers/createReleasableApiServer/createReleasableApiServer.test.ts
   ```

4. To verify the **Avandar is being updated** overlay interactively, invoke `ReleasableApp.start()` programmatically from `tests/e2e/helpers/ReleasableApp.ts` (it has no standalone CLI; `start()` returns `{ setRelease, setMainTable, stop }`), open `http://127.0.0.1:48730/signin`, and sign in with the seeded user defined in `seed/SeedData.ts`. Reload once so the service worker controls the page, call `setMainTable("missing")`, and open **Dashboards**.
   - **Before this change:** the page showed an error screen or false access denial, and reloading manually served the stale cached app.
   - **Now:** the full-screen **Avandar is being updated** dialog appears with **This usually takes a few minutes. The page will reload by itself when it's ready.** and blocks background hotkeys and Escape. Calling `setRelease("newer")` and `setMainTable("present")` lets the next automatic retry load **Dashboards** cleanly; call `stop()` when finished.

5. To verify the E2E preflight<sup>G6</sup> guard against non-local Supabase URLs, invoke Playwright with a non-loopback `VITE_SUPABASE_API_URL` and confirm it exits immediately with an error before starting any server:

   ```sh
   VITE_SUPABASE_API_URL=https://example.supabase.co pnpm test:e2e app-update-wait.spec.ts
   ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Electrobun | The desktop application shell that packages Avandar's web app as a native desktop app with bundled web files. Because reloading a bundled desktop webview cannot fetch a newer release, update waits<sup> G9</sup> are disabled whenever `isElectrobunPage` detects it. |
| **G2** Main table | The required Supabase database table (`dashboards`, named `MAIN_TABLE_NAME` in code) that this version of Avandar cannot work without. When a breaking database migration renames it, the missing-table error signals open browser tabs to wait for a newer app release. |
| **G3** Offline copy | The installed Workbox<sup>G10</sup> service worker and its `workbox-precache*` browser caches that let Avandar load offline. Before reloading during a breaking update, the app clears this copy so the browser fetches the newer release instead of re-serving old files. |
| **G4** Parquet transcoding (parquet conversions) | Converting an uploaded dataset file into Apache Parquet format locally inside the browser tab with DuckDB. Automatic update reloads wait for active conversions to finish so in-progress dataset imports are not lost. |
| **G5** PostgREST | The REST API layer that Supabase exposes in front of Postgres, which returns schema-cache error codes such as `PGRST205` (missing table) and `PGRST204` (missing column) when an older client queries a migrated database. |
| **G6** Preflight | A synchronous safety check that runs when Playwright loads its configuration, before any test server or browser starts. It aborts the test run if configured Supabase URLs point outside local loopback addresses. |
| **G7** Quiet window (quiet minute) | The 60-second period starting at page load during a resumed wait<sup> G8</sup>, after which offline service worker re-registration runs once the `dashboards` table is also confirmed present and no update error has occurred. Waiting out this period avoids re-downloading cached app files while an update is still rolling out. |
| **G8** Resumed wait (saved wait) | An update wait<sup> G9</sup> continued across a page reload from the tab's saved try count in `sessionStorage`. On startup, the reloaded tab probes the `dashboards` table to verify whether the newer release is live or whether retries must continue. |
| **G9** Update wait | The per-tab recovery lifecycle that covers Avandar with the **Avandar is being updated** dialog when the `dashboards` table is missing, lets active background work finish, clears the stale offline copy<sup> G3</sup>, and retries reloading up to 30 times. |
| **G10** Workbox | The service worker library used by Avandar's production PWA build to precache application files for offline use under `workbox-precache*` cache names. |

</small>
