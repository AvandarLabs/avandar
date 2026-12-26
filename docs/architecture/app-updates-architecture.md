# App updates and the offline copy

A normal release installs a new service worker in the background. The worker waits and the app shows an update notification. Accepting it activates the worker and reloads that tab. The app checks periodically and on a later return to the tab, and can show a dismissed notification again.

A release that renames the main table can make an already-open app incompatible with the database before the new app arrives. `MAIN_TABLE_NAME` is the single name used to recognize that specific missing-table error. Other errors do not start the update screen. When another failure reaches `AppErrorBoundary`, it probes the main table and can open the update screen if the table is missing.

The update screen first tries after five seconds, then once a minute, up to 30 tries. It holds automatic reloads while an upload, conversion, or guarded map save is running. At the tenth held try it offers Try again while automatic tries continue through 30; a manual reload can prompt the browser's native confirmation. Choosing Stay starts a new count. A failed map save is not retried by the update screen.

Before a reload, the app checks reachability, unregisters service workers and removes caches named `workbox-precache*` on a best-effort basis. Other caches, including downloaded models, are kept. The app waits until the update has stopped recurring before registering its offline copy again.

The app cache is shared across tabs. After the first automatic reload clears it, an old tab that is offline can no longer open unloaded parts. An error reaching a boundary displays Something went wrong; if the part belongs to the current screen, the error may replace that screen and discard unsaved edits. From that reload until the new offline copy is stored, this browser cannot open Avandar offline. When online, an old chunk may also be unavailable: the hosting rewrite sends unmatched paths to the app start page, which is not a valid chunk response.
