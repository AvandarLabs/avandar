# Desktop App on Tauri Roadmap

- **Repository:** `avandar` (base branch: `feat/tauri`, kept current by merging
  `develop` into it)
- **Goal:** Replace the unfinished Electrobun desktop app with a Tauri 2 app
  whose native side is Rust. It keeps data on disk, works without a connection,
  syncs safely, and is ready to release before anyone needs a certificate.
- **Non-Goals:** Linux. The Mac App Store and the Microsoft Store. MSI
  installers. Moving data out of any Electrobun build. Several app windows at
  once. Uploading people's original source files. Live collaboration. Remote
  sign-out of another device. Encrypting local files beyond what the operating
  system's own disk encryption does. Bun outside the desktop app.
- **Planning Rule:** Milestones define outcomes, boundaries, dependencies, and
  acceptance criteria only. With `$software-factory`, confirm whether the items
  form one deliverable or independent jobs. Plan a cohesive sequence in full
  before implementation and revalidate the remaining plans before each launch.
  Hand off independent issues separately.

This roadmap replaces the phased rollout in the
[Electrobun design](../specs/2026-05-13-electrobun-desktop-design.md). The
[Tauri design](../specs/2026-08-11-tauri-desktop-migration-design.md) describes
the native side in more detail.

## The one ordering rule

**Nothing before U1 needs a certificate, a developer account, a person testing
a build, or a production change.** Agents build and check milestones T01 to T33
alone. Everything that needs a person is in U1 to U3, at the very end, so it is
done once.

There is one small exception: T33 asks the user before the branch is pushed for
the first time. The user also answers the open [decisions](#decisions).

Milestone IDs start with T (Tauri) or U (needs the user), so they cannot be
confused with the Data Pages milestones, which are M01 to M32. IDs never change,
so the order can differ from the numbers: T33 comes before T31 and T32.

## Where the desktop app stands today

Read from the code on 2026-12-26. The app itself was not run.

| Area | State |
| --- | --- |
| Tauri app | A trial only: an empty window, a DuckDB test and a keychain test. The build workflow for all three targets exists, but GitHub has no record of it running |
| Local database schema | Done: one [baseline](../../apps/desktop/migrations/README.md) generated from `supabase/schemas/`, rewritten whenever the schema changes. The old converter is gone, so nothing can convert a later schema change yet. A database that already exists does not notice a new baseline, and developers delete it by hand |
| Queries and datasets | The Electrobun app has native DuckDB and a file store, but no screen uses them. The app still queries with the in-browser DuckDB and keeps data in browser storage |
| Cloud features | Many screens call Supabase from the window, which has no session on desktop. The workspace list, permissions, sharing, file storage, chat, connectors and several saves are affected |
| Screens over tables that are not mirrored | Subscriptions, invites, maps, comments, activity and plugins look for local tables that do not exist |
| Sync | The first launch copies the tables once. Later server changes mostly never arrive, and local edits never leave the device |
| Automated checks | No workflow on `develop` runs the desktop tests, the desktop type-check or the check that the baseline is current. No type-check covers the schema generator |

The August design ported the native services but not the screens that should use
them. T10 to T16 and T22 close that gap.

## Milestone Overview

| ID | Milestone | Source Issues | Depends On | Parallelizable With | Status |
| --- | --- | --- | --- | --- | --- |
| T01 | Build, run and test the real app on one Mac | - | None | T02, T03 | Pending |
| T02 | A real app window that starts and fails safely | `AVA-286`, `AVA-287` | None | T01, T03 | Pending |
| T03 | Every build says exactly which code it is | `AVA-468` | None | T01, T02 | Pending |
| T04 | The local database | `AVA-367` | T02 | T05, T06 | Pending |
| T05 | Datasets on disk, queried by native DuckDB | `AVA-368`, `AVA-370` | T02 | T04, T06 | Pending |
| T06 | Stay signed in and reopen offline | `AVA-369` | T02 | T04, T05 | Pending |
| T07 | CSV and Excel files import natively | `AVA-368` | T05 | T08 | Pending |
| T08 | All cloud traffic goes through the native side | `AVA-285` (part) | T06 | T07 | Pending |
| T09 | Switch to Tauri and remove Electrobun and Bun | `AVA-285` | T01, T04, T07, T08 | None | Pending |
| T10 | Every screen queries native DuckDB | - | T09 | T12, T13, T14, T17, T25, T28 | Pending |
| T11 | Add data from files on this computer | - | T10 | T15, T16, T18, T26, T27, T29, T30 | Pending |
| T12 | Save and export files | - | T09 | T10, T13, T14, T17, T25, T28 | Pending |
| T13 | Links and outside content behave | - | T09 | T10, T12, T14, T17, T25, T28 | Pending |
| T14 | Sign in through the browser | `AVA-791` | T09 | T10, T12, T13, T17, T25, T28 | Pending |
| T15 | Google, billing and account emails return to the app | - | T13, T14 | T11, T16, T18, T26, T27, T29, T30 | Pending |
| T16 | Offline AI on the desktop | - | T10 | T11, T15, T18, T26, T27, T29, T30 | Pending |
| T17 | Every local change is recorded for sync | `AVA-290`, `AVA-295` | T09 | T10, T12, T13, T14, T25, T28 | Pending |
| T18 | Server changes arrive and stay correct | `AVA-292`, `AVA-770` | T17 | T11, T15, T16, T26, T27, T29, T30 | Pending |
| T19 | Local edits reach the server | `AVA-291` (rows), `AVA-293` | T18 | T22 | Pending |
| T20 | Multi-step work saved offline | `AVA-291` (rows) | T11, T19 | T21, T24 | Pending |
| T21 | Dataset files upload and download in pieces | `AVA-291` (files) | T11, T19 | T20, T24 | Pending |
| T22 | Access, maps, comments and plugins offline | - | T18 | T19 | Pending |
| T23 | People can see what is synced | `AVA-294` | T20, T21 | T24 | Pending |
| T24 | Maps without a connection | - | T10, T22 | T20, T21, T23 | Pending |
| T25 | Logs, crashes and usage events survive | `AVA-483` | T09 | T10, T12, T13, T14, T17, T28 | Pending |
| T26 | Report a problem from the app | - | T25 | T11, T15, T16, T18, T27, T29, T30 | Pending |
| T27 | Disk space and damaged databases | - | T10, T17 | T11, T15, T16, T18, T26, T29, T30 | Pending |
| T28 | The app updates itself, proven with a throwaway key | `AVA-288` (part) | T09 | T10, T12, T13, T14, T17, T25 | Pending |
| T29 | Installers and signing, proven with throwaway certificates | `AVA-288` (part), `AVA-289` (part) | T10 | T11, T15, T16, T18, T26, T27, T30 | Pending |
| T30 | Local data survives later schema changes | `AVA-367` (part) | T01, T17 | T11, T15, T16, T18, T26, T27, T29 | Pending |
| T33 | Windows and Intel proven: CI is turned on | `AVA-289` (part) | T03, T11, T12, T15, T16, T23, T24, T26, T27, T28, T29, T30 | None | Pending |
| T31 | Every feature checked in the real app | `AVA-289` | T33 | None | Pending |
| T32 | Full release rehearsal and handover | `AVA-288` (part) | T31 | None | Pending |
| **U1** | **Needs the user: accounts, certificates and secrets** | `AVA-288` | T32 | None | Pending |
| **U2** | **Needs the user: merge, production settings and tests on clean computers** | `AVA-288`, `AVA-289`, `AVA-791` | U1 | None | Pending |
| **U3** | **Needs the user: launch** | `AVA-288` | U2 | None | Pending |

## Dependency Flow

```text
Wave 1    T01   T02   T03
Wave 2    T04   T05   T06            after T02
Wave 3    T07 (T05)   T08 (T06)
Wave 4    T09                        after T01, T04, T07, T08
Wave 5    T10   T12   T13   T14   T17   T25   T28     after T09
Wave 6    T11 (T10)       T15 (T13, T14)   T16 (T10)   T18 (T17)
          T26 (T25)       T27 (T10, T17)   T29 (T10)      T30 (T01, T17)
Wave 7    T19 (T18)   T22 (T18)
Wave 8    T20 (T11, T19)   T21 (T11, T19)   T24 (T10, T22)
Wave 9    T23 (T20, T21)
Wave 10   T33                        after T01 to T30, first run on Windows and Intel
Wave 11   T31                        after T33
Wave 12   T32                        after T31
--------  agents stop here, the user starts here  --------
Final     U1 -> U2 -> U3
```

The longest chain is T02, T05, T07, T09, T17, T18, T19, T21, T23, T33, T31, T32.
When not everything in a wave can run at once, take the milestones on that chain
first, then T10, because five others need it directly.

## Cross-Cutting Constraints and External Contracts

### Rules

- **Nothing old to protect.** The desktop app is version 0.0.0, and nobody has
  ever signed in to it. No milestone keeps earlier desktop sign-in, session or
  data behavior for its own sake. Until 0.1.0, a schema change may discard and
  rebuild the local database.
- **One generated schema.** The local schema comes from `supabase/schemas/` and
  is never edited by hand. Until U3 a schema change rewrites the baseline. T30
  builds what replaces that, and U3 freezes the baseline and switches it on.
- **Works offline by default.** A feature needs a connection only when a network
  is strictly required. Any feature that cannot work offline says so in the
  app, and its milestone lists it.
- **Offline support is automatic.** A feature built on the standard models,
  parsers and clients works offline without offline code of its own. A check
  fails when a new feature goes around that layer.
- **The native side holds the secrets.** It owns the session and is the only path
  to Supabase. The window never receives a token.
- **The web app does not change.** Each milestone keeps existing web behavior
  and passes the web suites it touches.
- **No production changes.** Milestones may add server code or migrations on
  `feat/tauri`. They must be additive. None of them reaches staging or production
  before the user merges the branch in U2.
- **Test-only parts stay out of releases.** The component that lets tests drive
  the app, and any relaxed update or network setting, must be absent from
  release builds. A check fails the build if one is present.
- **Production Supabase is never written by an agent.** Production steps are
  handed to the user as exact commands and click paths.

### How the branch works

- Every milestone collects on `feat/tauri`. One can be built in its own worktree
  and is then merged into `feat/tauri` locally.
- **Nothing is merged into `develop`, and no pull request is opened,** until the user
  approves it in U2. Nothing is pushed before T33.
- `develop` is merged into `feat/tauri` before each wave, and before any milestone
  that changes the database or a shared screen. Small, frequent syncs keep the
  final merge small.
- After each sync:
  1. Delete the desktop schema files that the old converter on `develop` still adds.
  2. List every new table as mirrored or not mirrored.
  3. Regenerate the baseline.
  4. Run all local checks from T01, and fix what the sync broke before new work
     starts.
- `develop` keeps the Electrobun app until U2.

### Where each target is checked

| Target | Until T33 | From T33 |
| --- | --- | --- |
| Apple Silicon Mac | Built and run on the development Mac, which has macOS 26 | Also on GitHub |
| Intel Mac | The Intel build runs on the same Mac through Rosetta | On a real Intel Mac at GitHub |
| macOS 15, the oldest supported version | Not run. The app only declares it | At GitHub |
| Windows x64 | **Never built or run** | At GitHub |

**Until T33, a criterion that names all three targets or both systems is checked on
the development Mac, in both Mac builds, and rechecked on every target in T33.** No
milestone before T33 relies on a GitHub run.

### How the app is tested

| What | Tool |
| --- | --- |
| Automated tests of the packaged app | Tauri's official route: WebdriverIO with `@wdio/tauri-service` and the driver it embeds in the app |
| An agent trying the real app | Short scripts through the same embedded driver |
| The web layer, in a browser | Playwright. It may also attach to the Windows web view from T33. It cannot attach to the Mac one |
| Native menus, system dialogs, and anything that cannot be driven the same way each time | The computer-use skill |

No community plugin or bridge is added for this.

### Checks every milestone passes

- Tests are written first, in Rust or TypeScript, for each new behavior.
- Once T01 has landed, all its local checks pass, in both Mac builds.
- The milestone's main flow is driven in the real packaged app, not only in a
  browser, once T01 has landed.
- Code that only Windows runs is written with the milestone, not left for T33. The
  milestone lists it, so that T33 knows what to look at.
- New text goes through Lingui. New screens work by keyboard and in a
  right-to-left language.
- No token, password, SQL value or dataset content appears in logs or error
  messages. Tests plant marker values and search for them.

### Working beside Data Pages

The [Data Pages work](../specs/2026-12-25-data-pages-design.md) runs at the same
time and changes the same app.

| Overlap | How both stay correct |
| --- | --- |
| Dashboards become pages, and tables are added and renamed | The local schema is generated, so it follows. T17 to T20 use the names that exist when each one starts |
| Page drafts and publications must sync to the desktop | T18 to T20 include them if those tables have reached this branch. Otherwise the sync that brings them adds them |
| A draft save is refused if someone else saved first | T19 and T20 respect that check. They never force a save through |
| Exports, publishing and pictures | T10 and T12 change the shared query and save paths, not the page editor |
| Data Pages checks its work on "the desktop build, run locally" | On `develop` that stays the Electrobun build until U2. Each sync checks the new pages in the Tauri build here |
| Both change the same screens for months | The syncs settle conflicts here, a little at a time, and never on `develop` |

### Facts that shape the plan

| Fact | Effect | How it is known |
| --- | --- | --- |
| The Mac web view cannot run the web app's service worker | Offline support cannot reuse the web approach (T10, T13) | Tested on macOS 26.3, in the engine alone |
| The Mac web view does not promise to keep browser storage | Important data must not live only there (T10, T16) | Same test |
| GPU access for AI works in the Mac web view on macOS 26 | Offline AI is possible there, not on older versions (T16) | Same test. A full model was not run |
| Once an app is prepared for Apple's checks, macOS refuses DuckDB's ready-made map extension. The file also cannot carry a normal code signature | The map extension needs a different packaging (T10, T29) | Tested with DuckDB 1.3.2 and a local signature |
| The update system has its own signing key, separate from Apple and Microsoft certificates | Updates can be proven early (T28) | [Tauri updater](https://v2.tauri.app/plugin/updater/) |
| Tauri's official test service embeds a driver in the app, and it works on macOS and Windows | Agents can click through the real app (T01) | [Tauri WebDriver](https://v2.tauri.app/develop/tests/webdriver/). Not yet tried here |
| Playwright can attach to the Windows web view but not to the Mac one | It cannot be the main tool for the real app | It needs a connection that only the Windows web view offers |
| The development Mac can build and run both Mac versions, but not Windows | Windows is first proven in T33 | Checked on the Mac: Apple Silicon, macOS 26, Xcode and Rosetta |
| `develop` still has the old schema converter and its files | Each sync brings some back, and they must be deleted | Read from `develop` |
| Pushing to `develop` starts the staging release | The merge in U2 changes staging at once | Read from the workflows |
| The local database has no foreign keys, checks, triggers or server-made default values | A local save can succeed and still be refused by the server. Offline saves must fill those values and check the rules themselves (T17, T19, T20) | Read from the baseline generator's rules |
| GitHub ends Intel Mac runners in fall 2027 | Intel checks need another home after that | [GitHub notice](https://github.blog/changelog/2025-09-19-github-actions-macos-13-runner-image-is-closing-down/) |

## Decisions

D1 to D9 were answered on 2026-12-26. D10 is open, and planning
can assume the recommendation until they are answered. The offline and sync
milestones below (T17 to T23) predate the answers to D5 and D6, and are being
redesigned.

| ID | Decision | Answer | Options | Recommendation | Needed before |
| --- | --- | --- | --- | --- | --- |
| D1 | How do milestones reach `develop`? | **(b), and only the user merges it, in U2.** `develop` is merged into `feat/tauri` to keep it current. Nothing goes the other way, and nothing is pushed before T33 | (a) One pull request each. (b) Collect on `feat/tauri` and merge once. (c) Collect until T09, then one each | It was (a), because `develop` moves fast and a long branch keeps colliding with Data Pages. With (b), frequent syncs carry that cost | T01 |
| D2 | How do cloud features work when the window has no token? | **(a).** Nobody has ever signed in, so nothing is kept for compatibility. The design is free to be the best one for Supabase sign-in and for opening the app offline | (a) Send all Supabase traffic through one narrow native path. (b) Rewrite each feature as its own native command. (c) Give the window a token | **(a)**. Existing screens work without a rewrite, new features work on the first day, and the token stays native | T08 |
| D3 | How does a person sign in when captcha is on? | **(a), as the only sign-in in a release build.** It uses PKCE, and the native side owns the session. A password path may exist for development and tests until T14 | (a) Open the browser and return to the app. (b) Show the captcha inside the app. (c) Exempt the desktop app | **(a)**. The captcha runs on a normal web address, where it is known to work. (b) may be refused because the app has no normal web address. (c) weakens sign-up protection | T14 |
| D4 | Which engine runs offline AI? | **(a).** An agent built for the desktop, using its memory and disk, is later work (`AVA-988`) | (a) The web app's engine where the computer supports it, and a clear message elsewhere. (b) A native engine on every computer. (c) No offline AI at launch | **(a)**. It reuses tested code. The cost is that people on macOS 15, which D8 allows, get no offline AI until they update to macOS 26. (b) covers them but adds a second engine to build, sign and tune | T16 |
| D5 | What works offline in the first version? | **(c), everything.** One shared layer must make every feature work offline, including future ones, with nothing to remember per feature | (a) Only the tables mirrored today. (b) Read everything the person can see, and edit data, pages, maps, dictionaries, concepts, crosswalks and comments. (c) Also sharing, invites, roles and billing | **(b)**. It meets the offline rule. The items in (c) decide who has access, so the server must check them at that moment | T19 |
| D6 | What happens when two people changed the same thing? | **(b).** Whether there is a smarter way is still to be investigated (`AVA-987`) | (a) The latest device clock wins. (b) Compare with the server version the edit started from. The later arrival wins, and the other version is kept and shown. (c) Always ask | **(b)**. A wrong clock cannot lose work, and nobody is interrupted | T19 |
| D7 | How is this ordered against Data Pages? | **Data Pages is ignored here.** A follow-up roadmap, before launch, replaces the desktop app's dashboards with the Data Pages work | (a) Run both, and follow table names as they are. (b) Wait for Data Pages. (c) Pause Data Pages at T09 | **(a)**. T01 to T09 barely touch pages, and each sync from `develop` brings page changes here. Only T17 to T20 need care | T17 |
| D8 | What is the oldest supported macOS? | **(a).** macOS 15 | (a) macOS 15. (b) macOS 14. (c) macOS 13 | **(a)**. It is the oldest version GitHub can still test, and it runs on both kinds of Mac. Anything older would be a promise that nobody checks | T02 |
| D9 | How do agents test the packaged app? | **(a), run locally until T33.** Agents use the same driver to try the app. Playwright covers the web layer, and the computer-use skill covers what cannot be driven reliably | (a) WebdriverIO with Tauri's built-in test driver. (b) Only check that the app starts. (c) Build our own driver | **(a)**. This reverses the August design on purpose. Without it, a person would have to test every build | T01 |
| D10 | How do map calculations ship on the Mac? | Open | (a) Build the map extension into the app. (b) Ship the ready-made file and turn off one macOS protection. (c) Keep map calculations in the in-browser engine | **(a)**, with (c) as the fallback if the build is impractical. (b) is allowed in Apple's checks, but it lets any native library load and Apple then checks the app more strictly | T10 |

Three choices can wait for the end because they need accounts: the Windows
signing provider, the publisher name people see, and the first public version
number. They are in U1 and U3. Updates come from GitHub Releases, as the August
design already decided.

## Part 1: Foundation

## T01: Build, Run and Test the Real App on One Mac

- **Outcome:** One command builds the desktop app on the development Mac, opens it, clicks
  through it and reports the result. An agent can also drive the real app freely while
  working.
- **Dependencies:** None. It uses the trial app that exists today.
- **In scope:**
  - Building and opening the Apple Silicon app, and the Intel app through Rosetta.
  - Automated tests of the packaged app with Tauri's official test service, starting with one
    launch test. A failure leaves a screenshot and logs.
  - Short scripts that let an agent open the app, read it, click, type and take screenshots
    through the same driver.
  - One command for all local checks: desktop unit tests, Rust tests, formatting, lint,
    type-checking, and the check that the baseline matches `supabase/schemas/`. The type-check
    also covers the desktop scripts, which no check reads today.
  - A check that the test driver is absent from release builds.
  - A short guide that says which tool to use for what, including Playwright and the
    computer-use skill.
  - Writing the GitHub workflow for all three targets, without running it.
- **Out of scope:** Any GitHub run, and proving Windows (T33). Signing (T29). Product behavior.
  Repairing the disabled web end-to-end job.
- **Acceptance criteria:**
  - From a fresh checkout on the development Mac, the documented commands build, open and test
    both Mac versions.
  - The launch test fails when the app is made to crash at startup.
  - A deliberate type error, Rust warning, failing test or outdated baseline each fails the local
    checks.
  - A release build that contains the test driver is refused.
  - A fresh agent, given only the guide, opens the app, clicks a button, reads the result and uses
    a native menu.
  - The written workflow passes a local syntax check, and nothing starts it by itself.
- **Readiness & verification:** The development Mac with Xcode and Rosetta. The Intel Rust target
  must be added first. No push, GitHub run or secret is needed.
- **Deferred to milestone spec:** How the driver is left out of releases, build times and caching.
  Also whether to try compiling for Windows on the Mac: Tauri calls it a last resort, and it could
  not run the app, but it might find some errors before T33.

## T02: A Real App Window That Starts and Fails Safely

- **Outcome:** The Avandar interface opens in a Tauri window with proper menus and
  window controls. If part of the native side fails to start, the window still
  opens and explains what is wrong.
- **Source issues:** `AVA-286`, `AVA-287`.
- **Dependencies:** None.
- **In scope:**
  - The window, its title bar and drag area on both systems, remembered size and
    position, and translated menus.
  - One running copy only: opening the app again brings the window forward.
  - macOS 15 as the oldest version the app accepts.
  - A typed connection between the window and the native side, with one shared
    error format and a check that both sides list the same operations.
  - A startup status for each native part, with translated recovery screens.
  - The least permissions the window needs, and a content policy that names each
    allowed source.
  - A question before closing or quitting with unsaved work or a running import.
- **Out of scope:** What the native parts do (T04 to T08). Deep links (T14).
- **Acceptance criteria:**
  - The packaged app shows the sign-in screen and correctly reports that it is
    running on the desktop.
  - A second launch leaves one app running and focuses its window.
  - Both Mac builds declare macOS 15 as their oldest version.
  - Each native part can be made to fail in a test, and each failure shows its
    own message while the rest of the app works.
  - The window cannot call an operation outside the allowed list, open a file, or
    run a command.
  - Quitting with unsaved work asks first, and choosing to stay keeps the work.
- **Readiness & verification:** Rust tests, contract tests, and the T01 driver once
  both milestones are on the branch. Native menus are checked with the computer-use
  skill.
- **Deferred to milestone spec:** Menu contents, the operation list format, and the
  exact content policy.

## T03: Every Build Says Exactly Which Code It Is

- **Outcome:** The web app, the desktop app and the server functions each report the
  commit they were built from, and usage events carry it.
- **Source issues:** `AVA-468`.
- **Dependencies:** None.
- **In scope:** One build identity shared by all three. Showing it in the app's
  About information. Storing it with usage events. A clear value for local and
  modified builds.
- **Out of scope:** Crash reports (T25). Release version numbers (T32).
- **Acceptance criteria:**
  - A build from a known commit reports that commit in the web app, the desktop
    app and a server function.
  - A usage event sent from a local stack stores the build identity.
  - A build with uncommitted changes is marked as such.
- **Readiness & verification:** An isolated local Supabase, because this adds a
  column. It reaches production with the release in U2.
- **Deferred to milestone spec:** Where each build reads the commit and the column
  design.

## T04: The Local Database

- **Outcome:** The app creates its local database from the generated baseline and
  reads and writes it safely, including after a schema change or a crash.
- **Source issues:** `AVA-367`.
- **Dependencies:** T02. The generated baseline, which is already done.
- **In scope:**
  - A single native owner of the database, with reads, writes and all-or-nothing
    groups of writes.
  - Creating the database on first launch.
  - Noticing that the baseline was rewritten and rebuilding, so that nobody deletes
    a database by hand again.
  - Applying numbered change files after the baseline, tested with hand-written
    samples.
- **Out of scope:** Producing those change files from Postgres migrations (T30).
  Recording changes for sync (T17). Recovery from damage (T27).
- **Acceptance criteria:**
  - A fresh install and a second launch both work, and the second changes nothing.
  - Rewriting the baseline under the same file name rebuilds the database at the next
    launch.
  - Sample changes apply once, in order, and keep existing rows. A failing change
    rolls back completely and leaves the old data readable.
  - Stopping the app during a write never leaves half a group saved.
  - Rust and TypeScript agree on dates, numbers, JSON, true or false, and empty
    values.
- **Readiness & verification:** Rust tests on temporary databases, and the T01
  driver.
- **Deferred to milestone spec:** How a baseline is identified and where the
  database file lives.

## T05: Datasets on Disk, Queried by Native DuckDB

- **Outcome:** A dataset stored as a file on disk can be queried by native DuckDB
  after a restart and without a connection.
- **Source issues:** `AVA-368`, `AVA-370`.
- **Dependencies:** T02.
- **In scope:**
  - A dataset file store with safe names, complete-or-nothing writes, listing,
    size and delete.
  - Native DuckDB with its own owner, memory limit and cancellation.
  - Loading Parquet files and returning typed results.
  - No downloads at run time.
- **Out of scope:** CSV and Excel (T07). Moving the screens over (T10).
- **Acceptance criteria:**
  - A stored Parquet file gives the same answers before and after a restart with
    the network off.
  - A write that is interrupted leaves the old file or none, never a partial one.
  - A name that tries to leave the data folder is refused.
  - Large whole numbers, decimals, dates, times, text and empty values match the
    in-browser DuckDB.
  - It works when the user's folder name has spaces and accented letters, on both
    systems.
  - A long query can be cancelled, and a query that exceeds its memory limit fails
    with a clear error while the app keeps running.
- **Readiness & verification:** Rust tests on the development Mac and shared sample
  files.
- **Deferred to milestone spec:** Folder layout, limits, and how large results reach
  the window.

## T06: Stay Signed In and Reopen Offline

- **Outcome:** Once signed in, a person stays signed in across restarts and can open the
  app without a connection. The native side owns the whole session.
- **Source issues:** `AVA-369`.
- **Dependencies:** T02.
- **In scope:**
  - The renewal token in the Mac Keychain or the Windows Credential Manager. The access
    token in memory only.
  - A stored identity, separate from any token, that opens the app offline.
  - One owner of session renewal, so two requests never renew at once.
  - Clear states: signed out, renewing, online, and signed in offline.
  - Signing out, online and offline.
  - A password path for development and tests, until T14 replaces it.
  - A design chosen on its merits. No earlier desktop sign-in behavior is kept.
- **Out of scope:** Browser sign-in, which is the only way into a release build (T14).
  Google (T15).
- **Acceptance criteria:**
  - Sign in, quit, turn the network off, reopen: the app opens for the same person, with
    their local data.
  - With the network back, the session renews without a sign-in screen.
  - A session the server has cancelled leads to the sign-in screen. A network
    failure does not.
  - Twenty requests at once cause one renewal.
  - Signing out removes the renewal token and the stored identity, online and offline.
  - The access token is never written to disk. Neither the window nor the logs ever contain
    a token.
  - A release build has no password form and no password operation. A check refuses the
    build if it has one.
- **Readiness & verification:** A local Supabase, a fake auth server for failures, and the real
  Keychain on the development Mac. The Windows Credential Manager is first used in T33. Until
  T14, a release build has no way to sign in, which is fine because none is released.
- **Deferred to milestone spec:** What the stored identity contains, how long it is trusted
  without a connection, and what happens when the credential store is locked.

## T07: CSV and Excel Files Import Natively

- **Outcome:** CSV, Excel and Parquet files become datasets on disk without the
  internet and without filling the window's memory.
- **Source issues:** `AVA-368`.
- **Dependencies:** T05.
- **In scope:** Choosing a file through the system dialog. CSV detection and
  options. Excel sheets, headers, dates and mixed columns, without the DuckDB
  Excel download. Progress and cancel.
- **Out of scope:** The Add data screens (T11). PDF tables (T11).
- **Acceptance criteria:**
  - A shared set of sample files gives the same columns, types and rows as the web
    app. Every intended difference is written down.
  - The samples include accented text, several encodings, empty cells, several
    sheets, dates from both Excel date systems, and broken files.
  - A 1 GB CSV imports with a bounded, recorded amount of memory.
  - The window cannot ask for a file that the person did not choose.
  - Cancelling removes the partial result.
- **Readiness & verification:** Rust tests on the development Mac with sample files. The
  system file dialog is checked with the computer-use skill.
- **Deferred to milestone spec:** Rules for guessing Excel types and very large
  workbooks.

## T08: All Cloud Traffic Goes Through the Native Side

- **Outcome:** Every existing online feature works on the desktop, because its
  requests travel through the native side with the person's session.
- **Source issues:** `AVA-285` (part).
- **Dependencies:** T06.
- **In scope:**
  - One native path for table reads and writes, server procedures, server
    functions, file storage, and streamed chat answers.
  - Limiting that path to Avandar's own Supabase project and known kinds of
    request.
  - Cancelling, timeouts, large uploads and downloads, and retry after a renewed
    session.
  - Using the computer's own proxy settings and trusted certificates, because many
    ministries and hospitals require both.
  - An inventory of every cloud call in the app, with a check that fails when a new
    one bypasses the path.
- **Out of scope:** Working offline (T17 to T22). Google and billing pages (T15).
- **Acceptance criteria:**
  - In a desktop run against a local Supabase, the workspace list, members,
    permissions, sharing, invites, subscription state, maps, comments, activity,
    crosswalks, dictionaries, concepts, geocoding and plugin installs all load and
    save.
  - A chat answer appears word by word and can be stopped.
  - A file upload and a download of 200 MB finish without holding the whole file in
    the window.
  - A request to any other address is refused.
  - With the network off, each call fails quickly with the "offline" error.
  - It works through a local test proxy that uses a private certificate.
- **Readiness & verification:** A local Supabase, a fake model server for chat, and a
  local proxy.
- **Deferred to milestone spec:** The allowed list, and how streams and uploads
  cross to the window.

## T09: Switch to Tauri and Remove Electrobun and Bun

- **Outcome:** There is one desktop app, built with Tauri. A computer without Bun can
  install, run, test and package it.
- **Source issues:** `AVA-285`.
- **Dependencies:** T01, T04, T07, T08.
- **In scope:**
  - Pointing every desktop client at the Tauri side.
  - Filling the local database at first sign-in, built as the first step of the
    later sync, not as separate code.
  - Tables that are not mirrored read from the server while online, so no screen
    looks for a missing local table.
  - Removing Electrobun, Bun, their tests, scripts, types and exceptions from the
    desktop app. The schema scripts already run without Bun.
  - One command for local development, an updated README, and a testing guide that
    replaces the
    [Electrobun testing strategy](../specs/2026-05-14-testing-strategy.md).
- **Out of scope:** Moving queries to native DuckDB (T10). Ongoing sync (T17 to T23).
- **Acceptance criteria:**
  - In the packaged app on all three targets: sign in through the development path, see
    the workspace, open the data manager, open a dashboard, sign out.
  - Every screen in the navigation opens without a missing-table error.
  - The desktop app installs, tests and packages in an environment where Bun cannot be
    found.
  - A search of active desktop code finds no Bun or Electrobun reference.
  - The web suites pass unchanged.
- **Readiness & verification:** The T01 checks, a local Supabase and the seed user. T33
  repeats the Bun check on computers that never had it.
- **Deferred to milestone spec:** The order of removal and which old tests become Rust
  tests.

## Part 2: The Product on the Desktop

## T10: Every Screen Queries Native DuckDB

- **Outcome:** Dashboards, the data explorer, maps, cases, chat and publishing all
  query native DuckDB over files on disk. Data no longer depends on browser
  storage.
- **Dependencies:** T09. Decision D10.
- **In scope:**
  - A native version of the query interface that the whole app already shares.
  - Keeping fetched and imported dataset files on disk, with the same freshness and
    cleanup rules as the web cache.
  - Map calculations on the native side, packaged so that they still load when the
    app is prepared for Apple's checks.
  - Stopping the in-browser DuckDB and the web app's service worker on the desktop.
- **Out of scope:** The Add data screens (T11). Map backgrounds offline (T24).
- **Acceptance criteria:**
  - The app's existing query tests pass against both engines, and every intended
    difference is written down.
  - After opening a dashboard, an explorer table and a map once, all three open again
    with the network off, after a restart.
  - Data first fetched from Google Sheets, Postgres, a file link and open data stays
    available offline.
  - Clearing browser storage loses no dataset.
  - A dataset larger than the web app can open is queried successfully, with memory
    recorded.
  - Map calculations work in a build with Apple's hardened mode turned on, using a
    local signature.
- **Readiness & verification:** T01 driver, sample datasets, and the development Mac for the
  hardened-mode check in both Mac builds.
- **Deferred to milestone spec:** How large results stream to charts, the way the map
  extension is packaged, and the licence terms of its geometry libraries.

## T11: Add Data From Files on This Computer

- **Outcome:** People add CSV, Excel, Parquet and PDF data through the normal screens,
  by choosing or dropping files, and imports run natively.
- **Dependencies:** T10.
- **In scope:** The Add data flow, including several files, previews, column settings,
  type changes and replacing a dataset's file. Dropping files on both systems. PDF
  tables. Resuming or clearly ending imports after a restart. Offline rules for people
  who chose to keep data on this computer only.
- **Out of scope:** Uploading the result (T21). Shapefiles, which have their own spec.
- **Acceptance criteria:**
  - Each file type is imported through the screens in the packaged app, by choosing and
    by dropping, online and offline.
  - Preview, final dataset and web result match for the shared sample files.
  - Closing the app during an import leaves either a finished dataset or none, and says
    which.
  - A file that is locked, moved or unreadable gives a clear message.
- **Readiness & verification:** T01 driver and the T07 sample files. Automated tests supply the
  chosen file at the native edge. The real dialog and a real drop are checked with the
  computer-use skill.
- **Deferred to milestone spec:** Limits and how PDF pages reach the native importer.

## T12: Save and Export Files

- **Outcome:** Every export in the app produces a real file where the person chose to
  save it.
- **Dependencies:** T09.
- **In scope:** CSV, Excel, text, image, QR code, consent record, dashboard PDF and map PDF
  exports. A system Save dialog with a sensible name. "Show in folder" after saving.
  Printing. A check that fails when new code exports the web way only.
- **Out of scope:** New export formats.
- **Acceptance criteria:**
  - Each export is run in the packaged app and the saved file opens and has the expected
    content.
  - Names with accents, slashes or 200 characters are saved safely on both systems.
  - Cancelling the dialog saves nothing and shows no error.
  - A full disk or a read-only folder gives a clear message.
  - Dashboard and map PDFs match the web versions page by page, within a set tolerance.
- **Readiness & verification:** T01 driver, with the save location supplied at the native
  edge. The real Save dialog is checked with the computer-use skill.
- **Deferred to milestone spec:** The full export list and the image comparison method.

## T13: Links and Outside Content Behave

- **Outcome:** Outside links open in the browser, shared links point at the web app, and the
  app loads nothing from the internet that it could carry itself.
- **Dependencies:** T09.
- **In scope:**
  - Outside links and new windows open in the default browser. The app window never
    navigates away.
  - Share links, copied gadget links, QR codes and invite links use the web address.
  - Fonts and other fixed files ship inside the app.
  - A written decision for each outside script and service: map backgrounds, address
    search, the feedback widget, captcha and Google.
  - Copy buttons, including images, and context menus.
- **Out of scope:** Flows that come back to the app (T14, T15).
- **Acceptance criteria:**
  - A crawl of every link in the app shows that none replaces the app window.
  - Every copied or shared link starts with the web address and opens in a browser.
  - With the network off, the app looks the same, including its fonts.
  - The content policy blocks an unlisted source, and using the app normally triggers no
    policy error.
  - Links with unusual or dangerous schemes are refused.
- **Readiness & verification:** T01 driver and a recorder for "open in browser" requests.
- **Deferred to milestone spec:** The outcome for each outside service.

## T14: Sign In Through the Browser

- **Outcome:** A person signs in on the web page, where captcha already works, and lands back
  in the desktop app, signed in. This is the only way to sign in to a release build.
- **Source issues:** `AVA-791`.
- **Dependencies:** T09. It builds on the session from T06.
- **In scope:**
  - Avandar's own link type that opens the app.
  - A hand-over with PKCE, so that only the app that asked can finish the sign-in.
  - Creating an account, resetting a password and confirming an email, all on the web page.
  - What to show while waiting, and when the browser never comes back.
  - Removing the development password path, and letting automated tests sign in through the
    hand-over.
- **Out of scope:** Google and billing (T15). New ways to sign in.
- **Acceptance criteria:**
  - With captcha switched on in a local Supabase, using Cloudflare's test keys, a person can
    sign in, sign up and reset a password, starting from the desktop app.
  - A hand-over that is reused, expired or started by another app is refused.
  - The link that returns to the app carries no token.
  - A link opens the app when it is closed, and reuses the window when it is open.
  - After signing in this way, the app reopens offline as T06 describes.
  - No build has a password form or a password operation any more.
- **Readiness & verification:** An isolated local Supabase with captcha on. The app must be
  installed in the Applications folder of the development Mac. Links on Windows are first
  checked in T33, and the real captcha in U2.
- **Deferred to milestone spec:** The server side of the hand-over and what the web page shows.

## T15: Google, Billing and Account Emails Return to the App

- **Outcome:** Every flow that needs a web page starts in the desktop app, finishes in the
  browser, and shows its result in the app.
- **Dependencies:** T13, T14.
- **In scope:** Connecting Google and choosing a sheet. Checkout and the billing page.
  Accepting a workspace invite. Links in account emails. Refreshing the app after the return.
- **Out of scope:** Changes to plans, prices or Google permissions.
- **Acceptance criteria:**
  - Against stand-ins for Google and the billing provider, each flow completes and the app shows
    the new state without a restart.
  - Cancelling in the browser leaves the app usable, with a way to try again.
  - A return link for another account is refused with a clear message.
  - With no connection, each entry point says why it is unavailable.
- **Readiness & verification:** Local stand-ins for both providers. The real ones are checked in
  U2.
- **Deferred to milestone spec:** Whether choosing a sheet happens fully on the web page.

## T16: Offline AI on the Desktop

- **Outcome:** On a capable computer, the assistant answers questions, runs queries and creates
  charts with no connection, using the data on disk. Other computers are told clearly.
- **Dependencies:** T10. Decision D4.
- **In scope:** The existing offline assistant and its tools running on native DuckDB. Model
  downloads that resume and survive a restart. A check of the computer before offering a model.
  Moving between online and offline chat.
- **Out of scope:** New models. New assistant abilities beyond what the web app has offline
  (`AVA-302` tracks those). Performance on a 16 GB laptop (`AVA-659`, checked in U2).
- **Acceptance criteria:**
  - On an Apple Silicon Mac with macOS 26 and no network, the packaged app answers a data
    question, creates a chart and saves it.
  - The same questions pass on a scripted stand-in model on all three targets.
  - An interrupted model download continues where it stopped.
  - A computer without the needed graphics support sees an explanation, not a failure.
  - Removing a model frees its disk space.
- **Readiness & verification:** The development Mac for the real model. GitHub's Windows computers have
  no suitable graphics card, so real answers on Windows wait for U2.
- **Deferred to milestone spec:** Which computers qualify and where models are kept.

## Part 3: Sync and Offline Work

## T17: Every Local Change Is Recorded for Sync

- **Outcome:** Saving something and remembering to send it happen together. A crash can never keep
  one without the other.
- **Source issues:** `AVA-290`, `AVA-295`.
- **Dependencies:** T09. Decision D7.
- **In scope:** Sync information for each row. A queue of changes. The rule that both are written in
  one step. A sync core with no network or clock of its own, and a randomized test harness that
  T18 to T21 extend.
- **Out of scope:** Sending or receiving anything (T18, T19).
- **Acceptance criteria:**
  - Every way of saving a mirrored table adds its queue entry. A new way that forgets fails a test.
  - Stopping the app at any point in thousands of random runs never leaves a change without its
    queue entry, or the reverse.
  - A failing random run can be replayed exactly from its seed.
  - Changes to the same row keep their order.
  - A row created offline has every value that the server would otherwise have filled in.
- **Readiness & verification:** Rust randomized tests, with a longer run on a schedule.
- **Deferred to milestone spec:** The design of the sync columns and queue tables.

## T18: Server Changes Arrive and Stay Correct

- **Outcome:** The desktop always moves toward what the server would show this person: new rows,
  edits, deletions, newly shared items and removed access.
- **Source issues:** `AVA-292`, `AVA-770`.
- **Dependencies:** T17.
- **In scope:**
  - Regular updates that continue where they stopped, on startup, on reconnect, on waking from sleep,
    and on request.
  - Comparing which rows the person can still see. Time stamps alone miss deletions, newly shared
    older rows and lost access.
  - Tables that carry no change time, such as the link between crosswalks and datasets.
  - Replacing the one-time copy from T09, which fixes crosswalk layouts and mappings that never
    refresh.
  - Clean separation when another account signs in, and removal of local data after access is lost.
  - Noticing that the server no longer supports this app version, and pausing without losing work.
- **Out of scope:** Sending local edits (T19). New mirrored tables (T22).
- **Acceptance criteria:**
  - For random sequences of server changes, the local copy ends equal to what the server shows that
    person.
  - A crosswalk edited on the web appears on the desktop without signing out.
  - Removing someone from a workspace removes its rows and dataset files from their desktop.
  - A second account on the same computer never sees the first one's rows.
  - Stopping an update at any point and continuing gives the same result.
  - An unsent local edit is never overwritten.
  - A workspace with 100,000 rows updates without freezing the window.
- **Readiness & verification:** A local Supabase with several users, a fake server, and the T17 harness.
- **Deferred to milestone spec:** Timing, page sizes, and how the visibility comparison stays cheap.

## T19: Local Edits Reach the Server

- **Outcome:** Edits made offline are sent when the connection returns, once each and in order. When
  two people changed the same thing, nothing disappears silently.
- **Source issues:** `AVA-291` (rows), `AVA-293`.
- **Dependencies:** T18. Decisions D5 and D6.
- **In scope:** Sending queued changes with retries. Recognizing a change that already arrived. Handling
  a refusal by the server. Detecting and settling conflicts. Keeping the version that lost. Warning
  before sign-out with unsent work.
- **Out of scope:** Saves that touch several tables through a server procedure (T20). Files (T21). The
  sync screen (T23).
- **Acceptance criteria:**
  - Two simulated devices with random edits, disconnections, crashes and wrong clocks always end with
    the same data, and every losing version can be found.
  - Repeating a request whose answer was lost changes nothing.
  - An edit that the server refuses, because of a rule or a lost permission, is reported, kept locally, and does not block later
    edits.
  - The server's permission rules decide every write. The desktop has no way around them.
  - Signing out with unsent work warns, and continuing keeps or discards it as the person chose.
- **Readiness & verification:** A local Supabase and the randomized harness with two devices.
- **Deferred to milestone spec:** Retry timing and how long losing versions are kept.

## T20: Multi-Step Work Saved Offline

- **Outcome:** Creating a dataset, saving a crosswalk, or editing a dictionary or concept works offline and
  later reaches the server as one complete action.
- **Source issues:** `AVA-291` (rows).
- **Dependencies:** T11, T19.
- **In scope:** An inventory of saves that go through server procedures. Each allowed one (decision D5)
  applied locally at once and queued as a whole. New items that refer to other new items. Page drafts, if
  they exist by then.
- **Out of scope:** Sharing, invites, roles and billing, which need a connection.
- **Acceptance criteria:**
  - Offline: import a CSV, build a dashboard on it, map it in a crosswalk, restart, reconnect. The web app
    then shows all of it, correctly linked.
  - A refused step leaves nothing half-created on the server and explains what to do.
  - The inventory is checked by a test, so a new multi-table save must state whether it works offline.
  - Every action that needs a connection says so before the person starts.
- **Readiness & verification:** A local Supabase, the harness and the T01 driver.
- **Deferred to milestone spec:** The queue format for each procedure.

## T21: Dataset Files Upload and Download in Pieces

- **Outcome:** Large dataset files travel in both directions and continue after an interruption, following each
  dataset's own storage choice.
- **Source issues:** `AVA-291` (files).
- **Dependencies:** T11, T19.
- **In scope:** Resumable uploads and downloads. Datasets marked "this computer only" never leave it. Checking that
  the file arrived whole. Not downloading what has not changed. Progress, pause and data use.
- **Out of scope:** Uploading original source files.
- **Acceptance criteria:**
  - An upload stopped several times, including by quitting, continues where it was and arrives identical.
  - A dataset marked "this computer only" causes no upload, checked at the network edge.
  - Its description still syncs, so a second device lists it and explains why the data is not there.
  - A damaged download is noticed and fetched again.
  - A new version replaces the old file only after it is complete.
- **Readiness & verification:** Local Supabase storage and a fault-injecting proxy.
- **Deferred to milestone spec:** Piece size, how many at once, and expiry of unfinished uploads.

## T22: Access, Maps, Comments and Plugins Offline

- **Outcome:** Opening the app offline shows the right workspace, the right permissions, and the maps, comments and
  plugins the person had while online.
- **Dependencies:** T18. Decision D5.
- **In scope:** Local copies of what the app needs to decide access: memberships, roles, sharing and plan. Local copies
  of maps, case comments and activity, and installed plugins with their settings. Offline availability in the
  navigation that follows what is really stored. Offline edits to maps and comments once T19 lands.
- **Out of scope:** Changing roles, sharing, invites or plans offline.
- **Acceptance criteria:**
  - After one online session, every navigation entry that decision D5 covers opens offline after a restart.
  - Permission checks give the same answers offline as online for an owner, an admin, an editor and a viewer.
  - Losing access while offline takes effect at the next connection.
  - Plan limits behave offline as they did at the last connection, for a stated period.
  - Installed plugins render offline when they need no network.
- **Readiness & verification:** A local Supabase with one user per role, and the T01 driver.
- **Deferred to milestone spec:** The exact table list and how long an offline plan is trusted.

## T23: People Can See What Is Synced

- **Outcome:** The app always shows whether work is saved online, waiting, sending or stuck, and lets people act.
- **Source issues:** `AVA-294`.
- **Dependencies:** T20, T21.
- **In scope:** A small, always-visible status. A details view with waiting changes, uploads, conflicts and errors.
  Sync now, retry, and restore the version that lost. An "update required" state.
- **Out of scope:** Mobile layouts. Notifications outside the app.
- **Acceptance criteria:**
  - Each state can be reached in a test and matches the real queue.
  - A conflict can be opened, compared and restored by keyboard alone.
  - Going offline and back updates the status within a few seconds, judged by real requests and not only by the
    system's network flag.
  - A screen reader announces important changes once, without repeating progress.
- **Readiness & verification:** T01 driver and the fault-injecting proxy. The design goes through the `impeccable` skill.
- **Deferred to milestone spec:** Layout and wording.

## T24: Maps Without a Connection

- **Outcome:** A map opens offline with its layers, boundaries and styling, on a plain background if no background was
  saved.
- **Dependencies:** T10, T22.
- **In scope:** Boundary files on disk. Layer calculations offline. A plain local background with label fonts and icons.
  Editing and exporting maps offline.
- **Out of scope:** Downloading whole regions of street maps. Address search, which needs a network.
- **Acceptance criteria:**
  - A map with points, regions, a heat layer and an area calculation opens after an offline restart and matches the online
    result, apart from the background.
  - A missing background never blocks the layers and is explained in the map.
  - Offline PDF export works.
- **Readiness & verification:** T01 driver with the network off.
- **Deferred to milestone spec:** Whether recently seen backgrounds may be stored under each provider's terms.

## Part 4: Ready to Release

## T25: Logs, Crashes and Usage Events Survive

- **Outcome:** When something goes wrong, there is a safe local record of it. Crashes, sync failures and usage events reach us
  when the person is back online.
- **Source issues:** `AVA-483`. It needs the offline event queue from `AVA-471`, so it includes that part for the desktop.
- **Dependencies:** T09. Uses T03 when it has landed.
- **In scope:** Local logs with size and age limits. Capturing native crashes, window crashes and hangs. Reporting on next launch.
  Queued usage events. Respecting the person's privacy choices.
- **Out of scope:** Outside crash services. Sync failure details, which T18 to T21 add to this record as they land.
- **Acceptance criteria:**
  - A forced native crash, a forced window crash and a forced hang each leave a record that the next launch reports once.
  - Events created offline arrive once, in order, with their original times.
  - With usage tracking declined, nothing is stored or sent.
  - Logs stay within their limits after a simulated month.
  - Planted secrets, SQL values and dataset values never appear in any record.
- **Readiness & verification:** A local Supabase and the T01 driver.
- **Deferred to milestone spec:** Limits and where reports are stored.

## T26: Report a Problem From the App

- **Outcome:** A person can describe a problem, see exactly what will be sent, and send it, even if they are offline right now.
- **Dependencies:** T25.
- **In scope:** A dialog in Settings and on every failure screen. A preview of the attached details. Leaving details out. Sending later.
  Saving the report as a file.
- **Out of scope:** A support inbox. Screen recording.
- **Acceptance criteria:**
  - The preview and the sent report are identical.
  - A report made offline is sent after reconnecting, once.
  - The dialog works when the database or DuckDB failed to start.
  - Test runs send nothing to a real inbox.
- **Readiness & verification:** A local server function with a stand-in destination.
- **Deferred to milestone spec:** The destination, chosen from the support route the app already has.

## T27: Disk Space and Damaged Databases

- **Outcome:** People can see and free the space Avandar uses. A damaged database can be repaired without losing work that has not been
  sent.
- **Dependencies:** T10, T17.
- **In scope:** Space used by datasets, models, logs and temporary files. Cleanup that can be fetched again later. Limits that follow free
  space, which covers the desktop part of `AVA-380`. Handling a full disk. Detecting damage, rescuing unsent changes, and rebuilding.
  Removing everything from this computer.
- **Out of scope:** Automatic deletion of data that exists only on this computer.
- **Acceptance criteria:**
  - The figures shown match the files on disk.
  - Cleanup never offers to delete the only copy of something without a separate, explicit confirmation.
  - A database damaged in several ways is detected, unsent changes are rescued to a readable file, and the app rebuilds and opens.
  - Filling the disk during an import, a sync and a query each gives a clear message and leaves old data intact.
  - "Remove everything" leaves no Avandar data, models or saved session behind.
- **Readiness & verification:** Rust tests with damaged files and small test disks, plus the T01 driver.
- **Deferred to milestone spec:** Limits and how often checks run.

## T28: The App Updates Itself, Proven With a Throwaway Key

- **Outcome:** An installed app finds a newer version, checks that it is genuine, installs it when the person agrees, and keeps all their data.
- **Source issues:** `AVA-288` (updates).
- **Dependencies:** T09.
- **In scope:** Checking for updates after startup. Showing notes and progress. Restarting only when asked, and never during an import or with
  unsaved work. Refusing files that were changed. The "update required" path. A test that makes its own key, builds two versions, updates from
  one to the other, and deletes the key.
- **Out of scope:** The real key (U1). GitHub Releases as the source (T32 rehearses the files, U2 uses the real place).
- **Acceptance criteria:**
  - On all three targets, version N installs N+1 from a local server, restarts, reports N+1, and still has its session, database and datasets.
  - A changed file, a wrong key, an older version, a broken description file and a lost connection each leave version N working.
  - Release settings contain no relaxed security option. A test checks this.
  - Being offline shows no error.
- **Readiness & verification:** The development Mac, both Mac builds, and a local server. The Windows update is first run in T33. No certificate or
  account is involved.
- **Deferred to milestone spec:** Timing and what forces an update.

## T29: Installers and Signing, Proven With Throwaway Certificates

- **Outcome:** Each target has an installer that installs and removes cleanly. The whole signing process works end to end with certificates that
  the test creates and deletes, so that the real ones only need to be dropped in. The Windows half is written here and proven in T33.
- **Source issues:** `AVA-288` (packaging), `AVA-289` (Windows installer).
- **Dependencies:** T10, because the map extension is the hardest part to sign.
- **In scope:**
  - The Mac disk image and the Windows installer, with icons, names, version details and third-party licence notices.
  - Signing every program file on both systems with self-made certificates, kept apart from the computer's own.
  - Apple's hardened mode, with the fewest exceptions, and a check of everything Apple's service is known to require that can be checked locally.
  - Windows computers that lack the web view component.
  - Upgrading, reinstalling and removing, and what happens to data each time.
- **Out of scope:** Real certificates, Apple's notarization service, and Microsoft's reputation checks (U1, U2).
- **Acceptance criteria:**
  - On all three targets: install, open, sign in, query a file, draw a map, upgrade over the old version, uninstall.
  - Every program file inside the package carries the test signature, and strict verification passes.
  - The hardened Mac app can import, query, use maps, reach the credential store and run offline AI.
  - An update signed with the same test certificate still reads the saved session without a new prompt.
  - Installing works for a person without administrator rights.
- **Readiness & verification:** The development Mac for both Mac builds. The Windows installer is first built, signed and run in T33.
- **Deferred to milestone spec:** The exceptions needed and the installer's options.

## T30: Local Data Survives Later Schema Changes

- **Outcome:** Everything needed to stop rewriting the baseline is built and proven, so that at launch a single
  switch protects people's data from then on.
- **Source issues:** `AVA-367` (the part about later changes).
- **Dependencies:** T01, T17. T17 adds the sync columns and queues that a schema change must keep.
- **In scope:**
  - A way to turn each new Postgres migration into one matching change for the local database. Nothing does
    this today.
  - A clear stop, with instructions, when a change cannot be converted safely.
  - A freeze switch. Once it is on, the baseline cannot be rewritten, and the checks require a desktop change or a
    recorded "not needed" for every new Postgres migration. T33 adds this to the GitHub run.
  - A check that the frozen baseline plus all later changes equals the schema that `supabase/schemas/` describes.
  - A written rule for later server changes, so that they do not break older apps that are still installed.
- **Out of scope:** Turning the switch on, which is U3. Converting the migrations that came before the baseline.
- **Acceptance criteria:**
  - Sample migrations add, rename and remove columns and tables, change a type, and move data. Each one is converted
    or stopped with a reason. None is skipped silently.
  - An app that holds rows, unsent changes and dataset files upgrades across several changes at once and keeps them all.
  - With the switch on, a rewritten baseline fails the checks, and so does a migration without its desktop change.
  - With the switch off, everyday work is unchanged.
  - A change that is wrong on purpose is caught by the comparison with `supabase/schemas/`.
- **Readiness & verification:** The local checks from T01. No Supabase stack is needed.
- **Deferred to milestone spec:** How much is converted automatically, how much is written by hand and only checked, and
  how data changes inside a migration are treated.

## T33: Windows and Intel Proven: CI Is Turned On

- **Outcome:** Every desktop check runs on GitHub and passes on an Apple Silicon Mac, a real Intel Mac and Windows x64. This is the first time
  that the app runs on Windows, on a real Intel Mac and on macOS 15.
- **Source issues:** `AVA-289` (the part that proves Windows).
- **Dependencies:** T03, T11, T12, T15, T16, T23, T24, T26, T27, T28, T29, T30. With these, every milestone from T01 to T30 is done.
- **In scope:**
  - **Asking the user before the first push.** The branch has never been pushed, the repository is public, and pushing publishes the work. The
    request asks for one approval that also covers the later pushes for T31 and T32.
  - Turning on the workflow from T01, started by pushes to `feat/tauri`. No pull request is needed.
  - Running every automated test, the update test and the installer and signing tests on each target.
  - A checklist of every earlier criterion that names all three targets or both systems, rechecked on each one.
  - Fixing what this finds. Windows needs the most care: the credential store, file names and locks, the web view, links that open the app, the
    title bar, and the installer.
  - The check that the baseline matches `supabase/schemas/`, and unsigned installers kept as downloads.
- **Out of scope:** Real certificates and publishing. A pull request to `develop`. A problem too large for a fix becomes its own milestone before
  T31.
- **Acceptance criteria:**
  - All checks pass on all three targets, on one commit, twice in a row.
  - Every line of the checklist has a result for each target.
  - On Windows: install, sign in through the browser, import a file, query it, draw a map, reopen offline, sync, update and uninstall.
  - The same flow passes on macOS 15, on both kinds of Mac.
  - The app installs, tests and packages on computers that never had Bun.
  - A deliberate type error, Rust warning, outdated baseline, or test driver in a release build each fails the run.
  - A push that changes only documents skips the native jobs.
  - The push publishes no package or release and changes nothing on staging or production.
- **Readiness & verification:** The user's approval to push. GitHub's Mac and Windows computers, which need no secrets.
- **Deferred to milestone spec:** Caching, time limits, which changes start the full run, whether a push also starts a web preview, and how tests on
  GitHub reach a Supabase stack. The local one needs Docker, which GitHub's Mac and Windows computers may not offer.

## T31: Every Feature Checked in the Real App

- **Outcome:** A written, tested list shows that each Avandar feature works on the desktop on all three targets, or says plainly why it does not.
- **Source issues:** `AVA-289` (Windows behaves as well as the Mac).
- **Dependencies:** T33.
- **In scope:**
  - A feature list covering data import, connectors, the explorer, dashboards and pages, gadgets, maps, cases and comments, crosswalks, dictionaries,
    concepts, geocoding, plugins, publishing, chat, billing, permissions, privacy settings and account settings.
  - For each: online, offline, and after a restart, driven in the packaged app.
  - Accessibility, right-to-left layout, every supported language, small windows and high-resolution screens.
  - Speed and memory targets compared with the web app, and app size.
  - A long session: a full simulated working day with sleep, network changes and sync.
  - Fixing what this finds. Anything larger becomes a new milestone before T32.
- **Out of scope:** New features. Real outside providers.
- **Acceptance criteria:**
  - Each line in the list links to a passing test, or to a written reason approved in this roadmap.
  - No desktop text is missing a translation, and no serious accessibility problem remains.
  - Startup, first dashboard, a large query and memory use meet the written targets.
  - The long session ends with the server and the desktop in agreement.
- **Readiness & verification:** All earlier test tools, a local Supabase, the development Mac, and the GitHub run from T33 for the other targets.
- **Deferred to milestone spec:** The targets and how the list is kept current.

## T32: Full Release Rehearsal and Handover

- **Outcome:** One workflow turns a version tag into complete release files for all targets. It has been run from start to finish with throwaway keys. The
  user has one short, exact guide for the final stage.
- **Source issues:** `AVA-288` (release process).
- **Dependencies:** T31.
- **In scope:**
  - The release workflow, with every signing and notarization step written and waiting for its secret. It refuses to publish if one is missing.
  - A complete rehearsal with throwaway signatures. Its files stay with the GitHub run and are never published as a release. The repository is
    public, so anyone signed in to GitHub can download them for as long as GitHub keeps them.
  - Version numbers, release notes and the update description file.
  - A rehearsal of the schema freeze from T30, inside the full release process, on an app that holds data.
  - Runbooks for release, a bad release, a lost key and an expiring certificate.
  - The step-by-step guide for U1 to U3, a results sheet to fill in, and an install page with its text and pictures.
  - Moving finished desktop specs to the archive.
- **Out of scope:** Real secrets, public releases, and production settings.
- **Acceptance criteria:**
  - The rehearsal produces installers, update files, signatures and a valid description file for all three targets.
  - Removing any one secret stops the workflow before it publishes, with a message that names it.
  - An app updates from rehearsal version N to N+1 using exactly those files.
  - The sample schema change reaches an app with data, and no data is lost.
  - A fresh agent follows the user guide with stand-in values and finds no missing step.
- **Readiness & verification:** GitHub's computers, under the approval from T33.
- **Deferred to milestone spec:** The workflow layout and the version scheme.

## Part 5: The Final Stage, Which Needs the User

Everything above is finished before this starts. The guide from T32 has the exact clicks and commands.

## U1: Needs the User: Accounts, Certificates and Secrets

- **Outcome:** Every account, certificate and key exists, is backed up, and is stored where only the release workflow can use it.
- **Source issues:** `AVA-288`.
- **Dependencies:** T32.
- **In scope:** This list, in this order, because the first two can take days.

| # | What the user gets or does | Notes |
| --- | --- | --- |
| 1 | An Apple Developer Program membership | 99 USD a year. A company needs a [D-U-N-S number](https://developer.apple.com/support/D-U-N-S/), which is free and can take about five business days. The legal name is what people see on the Mac |
| 2 | A Windows signing service and its identity check | [Microsoft's options](https://learn.microsoft.com/windows/apps/package-and-deploy/code-signing-options): its own Artifact Signing service, or a certificate from another company. Recommended: Artifact Signing, if the company or person is in an eligible country. Check the price and rules on that day |
| 3 | A "Developer ID Application" certificate from Apple, exported with a password | Only the account holder can create it |
| 4 | An App Store Connect API key for notarization | The key file, key ID and issuer ID. The file can be downloaded once |
| 5 | The real update key and its password | Made on the user's computer with one command, no account needed. **Losing it means that installed apps can never update.** Keep two backups in different places |
| 6 | A protected GitHub environment named `desktop-release` | The user is the required approver. Only version tags may use it |
| 7 | The secrets below, added to that environment | None is ever pasted into a chat, a file in the repository or a pull request |

| Secret | From |
| --- | --- |
| `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY` | Item 3 |
| `KEYCHAIN_PASSWORD` | Any new random value, used only during the build |
| `APPLE_API_ISSUER`, `APPLE_API_KEY`, `APPLE_API_PRIVATE_KEY` | Item 4 |
| `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Item 5 |
| The Windows signing values | Item 2. The names depend on the provider |

- **Out of scope:** Publishing anything.
- **Acceptance criteria:**
  - The release workflow's secret check passes.
  - A signed build that is not released finishes for all three targets, Apple accepts it, and both systems report the right publisher.
  - The update key was restored once from a backup and still works.
- **Readiness & verification:** The user does the list. An agent reads the workflow results.
- **Deferred to milestone spec:** Nothing. The T32 guide covers it.

## U2: Needs the User: Merge, Production Settings and Tests on Clean Computers

- **Outcome:** A signed trial version works on computers that have never seen Avandar, against the real services.
- **Source issues:** `AVA-288`, `AVA-289`, `AVA-791`.
- **Dependencies:** U1.
- **In scope, first the merge and the production settings:**

| # | Step, done by the user |
| --- | --- |
| 1 | **Approve merging `feat/tauri` into `develop`.** This is the first time any of this work reaches `develop`. An agent prepares the pull request after one last sync, with all checks passing for desktop and web. **Merging starts the staging release at once** |
| 2 | Look at the web app on staging. The desktop work must not have changed it |
| 3 | Release `develop` to production the normal way, so that the database changes, server functions and web pages the desktop needs are live. This includes the build identity (T03), browser sign-in (T14), and the crash and problem reports (T25, T26) |
| 4 | Supabase Auth: allow the desktop return address, if T14 uses one. Captcha stays on |
| 5 | Google Cloud and the billing provider: add the return addresses T15 lists |
| 6 | Web app settings: add any new values the guide lists |

- **Then the tests,** on an Apple Silicon Mac, an Intel Mac and a Windows 11 x64 PC. Each is new or freshly reset, with no developer tools. One of them has 16 GB of memory:

| # | Check on each computer |
| --- | --- |
| 1 | Download in a browser and install. Write down every warning the system shows |
| 2 | Sign in through the browser with a real account and the real captcha |
| 3 | Import a file, open a dashboard and a map, export a PDF |
| 4 | Connect a real Google account and choose a sheet |
| 5 | Start and cancel a checkout, and open the billing page |
| 6 | Turn the network off, restart, make changes, reconnect, and see them on the web |
| 7 | Use offline AI and judge its speed (`AVA-659`) |
| 8 | Update from the first signed trial version to the second, from GitHub Releases. Still signed in, data intact |
| 9 | Uninstall and check what remains |

- **Out of scope:** New features. Fixes are made by agents, and the affected checks are repeated on a new trial version.
- **Acceptance criteria:**
  - Nothing reached `develop`, staging or production before the approval in step 1.
  - Every line passes on every computer, or has a fix or an accepted reason in the results sheet.
  - The Mac opens the app without a security block.
  - Windows shows the right publisher. A SmartScreen warning is acceptable at first: Microsoft builds trust over time.
- **Readiness & verification:** Three computers, a real Avandar account, a Google account, and trial versions marked as pre-releases. **Pre-releases on GitHub are visible to everyone.**
- **Deferred to milestone spec:** Nothing. The T32 guide covers it.

## U3: Needs the User: Launch

- **Outcome:** The first version for real users is public, and from then on their data is always kept.
- **Source issues:** `AVA-288`.
- **Dependencies:** U2.
- **In scope:**

| # | Step | Who |
| --- | --- | --- |
| 1 | Say "go" and confirm the version, 0.1.0 | User |
| 2 | **Freeze the local database baseline** by switching on what T30 built. From here on, each new Postgres migration is also converted one to one, and local data is never discarded again | Agent prepares, user merges |
| 3 | Make the check required that every new Postgres migration has its desktop version | Agent prepares, user merges |
| 4 | Read the privacy notice and terms for local data, logs, crash reports and problem reports, and update them if needed | User |
| 5 | Tag the version and approve the protected release | User |
| 6 | Install the public version on one Mac and one Windows PC as a last check | User |
| 7 | Publish the download page and announce it | User |
| 8 | Release 0.1.1, even if small, to prove that the first public version can update | Agent prepares, user approves |

- **Out of scope:** Store listings and paid promotion.
- **Acceptance criteria:**
  - The public version installs and updates to 0.1.1 with data intact.
  - A migration merged after the freeze reaches an installed app without losing data.
  - This roadmap and the Tauri design move to the archive.
- **Readiness & verification:** The frozen-schema tests from T30 run in CI from step 2.
- **Deferred to milestone spec:** Nothing. The T32 guide covers it.

## What Stays Unproven, and Until When

**Windows is unproven until T33.** Until then nobody has built the app for Windows or opened it there, because the development Mac cannot.
Every milestone before T33 is finished on Mac evidence only. DuckDB, the credential store, file handling, the web view, the installer and
updates all meet Windows for the first time in one milestone. This is the largest schedule risk in the roadmap, so expect T33 to find real
work.

| Unproven | Until | Why | What lowers the risk earlier |
| --- | --- | --- | --- |
| The app on Windows, in any form | T33 | No Windows computer before then | Each milestone writes and lists its Windows code |
| A real Intel Mac, and macOS 15 | T33 | The development Mac has Apple Silicon and macOS 26 | The Intel build runs through Rosetta all along |
| Physical Intel Macs and Windows PCs | U2 | GitHub's computers are not a person's own computer | T33 and T31 run on GitHub |
| Apple accepts the app | U1 | Needs a paid Apple account | T29 signs everything, uses hardened mode and runs strict checks |
| No security block on a stranger's Mac | U2 | Needs Apple's approval and a clean Mac | T29 |
| Windows publisher name and SmartScreen behavior | U2 | Needs a real certificate and time to build trust | T33 signs with a test certificate |
| The saved session survives a real signed update | U2 | Depends on the real certificate | T29 tests it with one test certificate |
| Updates from GitHub Releases | U2 | Needs a public release | T28 and T32 use the same files from a test place |
| Sign-in with the real captcha | U2 | Needs production | T14 uses Cloudflare's test keys, which accept any address |
| Real Google and billing flows | U2 | Need real accounts | T15 uses stand-ins |
| Offline AI on Windows, and on a 16 GB laptop | U2 | GitHub's Windows computers have no suitable graphics card | T16 tests the real model on the development Mac |

If Apple's check fails in U1, the likely cause is the map extension. Decision D10 exists to avoid that.

## Linear Coverage

| Issue | Where it lands |
| --- | --- |
| `AVA-285` | T08 and T09. It closes with T09 |
| `AVA-286`, `AVA-287` | T02 |
| `AVA-367` | T04. T30 builds the "one migration per Postgres migration" part, and U3 switches it on |
| `AVA-368` | T05 and T07 |
| `AVA-369` | T06 |
| `AVA-370` | T05 |
| `AVA-288` | T28, T29 and T32 without certificates. U1 to U3 with them |
| `AVA-289` | T29, T33 and T31. U2 on a real PC |
| `AVA-791` | T14. U2 with the real captcha |
| `AVA-290`, `AVA-295` | T17 |
| `AVA-291` | T19 and T20 for rows, T21 for files |
| `AVA-292` | T18 |
| `AVA-293` | T19. Decision D6 changes how a conflict is detected |
| `AVA-294` | T23 |
| `AVA-770` | T18 |
| `AVA-483` | T25 |
| `AVA-468` | T03 |

Related issues that are not part of this roadmap's own scope:

| Issue | Treatment |
| --- | --- |
| `AVA-471` (queue usage events offline) | T25 does the desktop part. The web part stays separate |
| `AVA-380` (limits that follow free disk space) | T27 does the desktop part. The web part stays separate |
| `AVA-302` (more offline assistant abilities) | Deferred. T16 brings the desktop level with the web app, and new abilities then arrive on both |
| `AVA-659` (offline AI on a 16 GB laptop) | U2, because it needs a real laptop |

## Deferred on Purpose

| Item | Reason |
| --- | --- |
| Opening `.ava` plugin files by double-click | The file format does not exist yet. The plugin work can add it later |
| Shapefile import on the desktop | It has its own spec and should be built once for both |
| Storing street-map backgrounds for whole regions | Depends on each provider's terms and is a feature of its own |
| Smaller update downloads | The full download works. Add it if size becomes a complaint |
| Installing for all users of a PC, and mass rollout tools | Wait for a customer who needs it |
| Intel Mac checks after GitHub retires those runners in fall 2027 | Decide in 2027 from usage figures |
