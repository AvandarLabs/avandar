# Waiting for an app update

A tab can outlive the release that opened it. When a database release renames the main table, the old app recognizes that table's missing error and presents a full-screen update message while it waits for compatible app files. A boundary also probes for the missing table when another error arrives first. Other errors keep their ordinary handling.

The first automatic try is after five seconds and later tries are one minute apart, with at most 30. An upload, conversion, or guarded map save holds automatic reload. At the tenth held try, Try again appears, while automatic tries continue through 30. A manual try can show the browser's native confirmation for unfinished work. Choosing Stay starts a new count. A failed map save is not retried by the update screen.

## Why the obvious solutions do not work

| Approach | Limitation |
| --- | --- |
| Reload immediately | The old service worker can serve the same app, and unfinished work can be lost. |
| Clear all browser data | Unrelated cached data, such as downloaded models, would be lost. |
| Treat every error as an update | Ordinary network and application failures would be hidden. |
| Install the offline copy on every retry | Repeated downloads would be discarded by the next cleanup. |

## Cache handling

Each reload attempt checks that the app is reachable, then best-effort unregisters service workers and deletes `workbox-precache*`, retaining other caches. Reinstallation waits until the update is over. This affects all tabs on the origin: an old tab offline can no longer open unloaded parts. If the error reaches a boundary, Something went wrong appears; a failure in the current screen may replace it and discard unsaved edits. From the first automatic reload until the new offline copy is stored, this browser cannot open Avandar offline. The hosting rewrite sends unmatched paths to the app start page, which fails as a chunk response. If such a failure reaches `AppErrorBoundary`, its main-table probe can open the update screen when the table is missing.

## Try it locally

With a healthy local Supabase stack, use `tests/e2e/helpers/ReleasableApp.ts` to start a development-mode build on loopback ports 48730 and 48731. Check those ports and the development server port are free first. The helper forwards only to local Supabase and changes its HTTP answers without changing the database. Sign in with the seed user, set the helper's main table to `missing`, and open Dashboards. Set the release to `newer` and the table to `present` to see the next retry recover.

For the held state, keep a disposable local upload in progress while the table is missing, wait for the tenth held try, and use Try again to exercise the native confirmation. The single `app-update-wait.spec.ts` browser spec also exercises an old release, a later release, and an ordinary network failure.
