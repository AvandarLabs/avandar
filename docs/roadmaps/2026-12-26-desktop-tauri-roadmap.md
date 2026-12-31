# Desktop App on Tauri Roadmap

- **Repository:** `avandar` (base branch: `feat/tauri`, kept current by merging
  `develop` into it)
- **Goal:** Replace the unfinished Electrobun desktop app with a Tauri 2 app.
  Every feature works without a connection, data syncs safely, and the app is
  ready to release before anyone needs a certificate.
- **Non-Goals:** Linux. The Mac App Store. MSI installers. Moving data out of
  any Electrobun build. Several app windows at once. Uploading people's
  original source files. Live collaboration. Remote sign-out of another
  device. Encrypting local files beyond the system's own disk encryption. The
  plugin marketplace. Data Pages within the T and S milestones (see D7). Bun
  outside the desktop app.
- **Approval:** The owner approved this roadmap and both designs on 2026-12-26
  and updated the delivery rules on 2026-12-29. The entries under [Made for the owner](#made-for-the-owner) were added on 2026-12-29 and approved on the owner's behalf, not by the owner.
- **Planning rule:** Plan the sequence together and recheck the remaining plans
  before each milestone. This roadmap defines outcomes, boundaries, dependencies
  and acceptance criteria.

| Document | What it owns |
| --- | --- |
| This roadmap | The order of all work, the desktop milestones and the owner's decisions |
| [Desktop proposal](../specs/2026-08-11-tauri-desktop-migration-design.md) | How the desktop app is built, and why |
| [Offline design](../specs/2026-12-26-offline-first-architecture-design.md) | How offline work and sync are built, and the details of S01 to S23 |

It replaces the phased rollout in the
[Electrobun design](../specs/2026-05-13-electrobun-desktop-design.md).

## The one ordering rule

**Publish milestones as pull requests throughout the work.** Each targets
`feat/tauri` or, when stacked, its parent milestone's branch. Only merge a pull
request after the owner approves that particular request. Stack dependent work
while approval is pending. See [How the branch works](#how-the-branch-works).

Build and check waves 1 to 12 on a Mac with local Supabase. After T32, write and
deliver the [Data Pages follow-up](#working-beside-data-pages), then repeat the
affected checks. **T33 is the first GitHub desktop build.** After T33, complete the
[final follow-up milestone](#final-follow-up-milestone).

**Stop before U1.** The owner handles U1 through U3, including the merge from
`feat/tauri` into `develop` in U2. If a check needs a different system, a missing
permission or an owner decision, record it in [Checks that wait](#checks-that-wait)
and continue with the remaining work.

| Prefix | Meaning |
| --- | --- |
| T | Desktop app. Defined in this roadmap |
| S | Offline core. Defined in the [offline design](../specs/2026-12-26-offline-first-architecture-design.md#milestones). Listed here by ID and title only |
| U | Needs the owner |
| M | Web Data Pages work. The desktop follow-up has its own roadmap |

IDs never change and are never used again, so the order can differ from the
numbers. [Retired IDs](#retired-milestones) are listed below.

## Where the desktop app stands today

Checked against the source on 2026-12-29, without running the app.

| Area | State |
| --- | --- |
| Tauri app | The [trial host](../../apps/desktop/src-tauri/src/lib.rs) opens one window on the [ordinary web build](../../apps/desktop/src-tauri/tauri.conf.json). DuckDB and the credential store have [separate tests](../../apps/desktop/src-tauri/tests/cross_platform_spike.rs). The host has no app commands yet |
| Queries and datasets | Electrobun registers native DuckDB and a file store in the [platform provider](../../src/config/platform/PlatformProvider/PlatformProvider.tsx). The product query and dataset paths still use browser DuckDB and browser storage |
| Cloud features | Electrobun handles sign-in in the host. Several clients still expect a Supabase session in the window, including the chat stream. Desktop also disables saved-map suggestions and [map lookups in chat](../../src/clients/maps/readChatMap/readChatMap.ts) |
| Local tables | The [handwritten list](../../apps/desktop/sync/syncable-tables.ts) includes dashboards, datasets, workspaces and memberships. It excludes maps, invitations, subscriptions, comments, activity and plugin installs. The [CRUD client](../../shared/RdbCrudClient/createRdbCrudClient.ts) routes standard calls to SQLite. Custom calls normally use Supabase, but [crosswalk mappings](../../src/clients/crosswalks/CrosswalkClient.ts) already use local rows on desktop. The hidden-layout count needs a connection |
| Sync | At sign-in and online session refresh, the [snapshot](../../apps/desktop/main/services/SnapshotBootstrap/SnapshotBootstrap.ts) fills empty tables. Only location settings and found locations get a full refresh. There is no general pull of later changes or queue to send local edits |
| Automated checks | The three-target spike workflow is manual only. The [develop pull request checks](../../.github/workflows/pr-develop.yaml) omit the desktop suites and desktop type-check. The [desktop TypeScript project](../../apps/desktop/tsconfig.json) leaves out the SQLite generator and other desktop scripts |

## Milestone Overview

All milestones, in the order they can start. **Wave** says what can run at the
same time by product dependency. A shared file or a check that needs the
other change can split a wave into smaller batches. S titles link to their
details in the offline design.

| Wave | ID | Milestone | Source issues | Depends on | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | T01 | Build, run and test the real app on one Mac | - | None | [PR #406](https://github.com/AvandarLabs/avandar/pull/406) |
| 1 | T02 | A real app window that starts and fails safely | `AVA-286`, `AVA-287` | None | [PR #407](https://github.com/AvandarLabs/avandar/pull/407) |
| 1 | T03 | Every build says exactly which code it is | `AVA-468` | None | [PR #402](https://github.com/AvandarLabs/avandar/pull/402) |
| 1 | T34 | DuckDB with maps, working in a hardened Mac app | - | None. Decision D10 | [PR #408](https://github.com/AvandarLabs/avandar/pull/408) |
| 1 | S01 | [One comment makes the whole trip](../specs/2026-12-26-offline-first-architecture-design.md#s01-one-comment-makes-the-whole-trip) | `AVA-367` (part) | None | Pending |
| 2 | T35 | A private folder, safe files and app signals | `AVA-370` (part) | T01, T02, S01 for the signal check | Pending |
| 2 | T06 | Stay signed in and reopen offline | `AVA-369` | T02, T35 | Pending |
| 2 | S02 | [The server functions are complete](../specs/2026-12-26-offline-first-architecture-design.md#s02-the-server-functions-are-complete) | - | S01, T03 | Pending |
| 2 | S03 | [Every client is found by itself](../specs/2026-12-26-offline-first-architecture-design.md#s03-every-client-is-found-by-itself) | `AVA-367` (part) | S01, T01 | Pending |
| 3 | T05 | Datasets on disk, queried by native DuckDB | `AVA-368` (part), `AVA-370` | T34, T35 | Pending |
| 3 | T08 | All cloud traffic goes through the native side | `AVA-285` (part) | T06, T35 | Pending |
| 3 | T14 | Sign in through the browser | `AVA-791` | T06 | Pending |
| 3 | S04 | [A whole workspace arrives and stays correct](../specs/2026-12-26-offline-first-architecture-design.md#s04-a-whole-workspace-arrives-and-stays-correct) | `AVA-292`, `AVA-770` | S02, S03 | Pending |
| 3 | S05 | [The queue survives anything](../specs/2026-12-26-offline-first-architecture-design.md#s05-the-queue-survives-anything) | `AVA-290`, `AVA-291` (part), `AVA-295` | S02, S03, S04 | Pending |
| 3 | S10 | [Records for this computer only](../specs/2026-12-26-offline-first-architecture-design.md#s10-records-for-this-computer-only) | - | S03 | Pending |
| 4 | T07 | CSV, Excel and Parquet files import natively | `AVA-368` (part) | T05 | Pending |
| 4 | T09 | Switch to Tauri and remove Electrobun and Bun | `AVA-285` | T01, T08 | Pending |
| 4 | S06 | [Conflicts keep both versions](../specs/2026-12-26-offline-first-architecture-design.md#s06-conflicts-keep-both-versions) | `AVA-293` | S05. Decision O4 | Pending |
| 4 | S07 | [Combined reads and server answers work offline](../specs/2026-12-26-offline-first-architecture-design.md#s07-combined-reads-and-server-answers-work-offline) | - | S04 | Pending |
| 4 | S11 | [Local data survives an app upgrade](../specs/2026-12-26-offline-first-architecture-design.md#s11-local-data-survives-an-app-upgrade) | `AVA-367` (part) | S04, S05 | Pending |
| 5 | T10 | Every screen queries native DuckDB | - | T05, T09 | Pending |
| 5 | T12 | Save and export files | - | T09 | Pending |
| 5 | T13 | Links and outside content behave | - | T09 | Pending |
| 5 | T25 | Logs, crashes, usage events and problem reports | `AVA-483`, `AVA-471` (part) | T03, T09 | Pending |
| 5 | T28 | The app updates itself, proven with a throwaway key | `AVA-288` (part) | T09 | Pending |
| 5 | S08 | [People see what is waiting, refused or replaced](../specs/2026-12-26-offline-first-architecture-design.md#s08-people-see-what-is-waiting-refused-or-replaced) | `AVA-294` | S06 | Pending |
| 5 | S09 | [The core runs inside the desktop app](../specs/2026-12-26-offline-first-architecture-design.md#s09-the-core-runs-inside-the-desktop-app) | - | S04, S05, **T09** | Pending |
| 5 | S12 | [Several records at once, and dataset procedures](../specs/2026-12-26-offline-first-architecture-design.md#s12-several-records-at-once-and-dataset-procedures) | `AVA-291` (part) | S06, S07 | Pending |
| 5 | S14 | [Dataset files have versions](../specs/2026-12-26-offline-first-architecture-design.md#s14-dataset-files-have-versions) | - | S06 | Pending |
| 6 | T11 | Add data from files on this computer | - | T07, T10 | Pending |
| 6 | T15 | Google, billing and account emails return to the app | - | T13, T14 | Pending |
| 6 | T29 | Installers and signing, proven with throwaway certificates | `AVA-288` (part), `AVA-289` (part) | T10, T14, T28 | Pending |
| 6 | T36 | A plugin added later runs without a new build | - | T10, T13 | Pending |
| 6 | S13 | [Access ends when it should](../specs/2026-12-26-offline-first-architecture-design.md#s13-access-ends-when-it-should) | - | S09 | Pending |
| 6 | S15 | [The remaining procedures work offline](../specs/2026-12-26-offline-first-architecture-design.md#s15-the-remaining-procedures-work-offline) | `AVA-291` (part) | S12 | Pending |
| 6 | S17 | [Sharing and roles: prepare, then confirm](../specs/2026-12-26-offline-first-architecture-design.md#s17-sharing-and-roles-prepare-then-confirm) | - | S08, S12 | Pending |
| 6 | S22 | [The package works in another project](../specs/2026-12-26-offline-first-architecture-design.md#s22-the-package-works-in-another-project) | - | S12 | Pending |
| 7 | T16 | Offline AI on the desktop | - | T10, S09, S10, S15 | Pending |
| 7 | T24 | Maps without a connection | - | T10, T12, T13, S07, S09, S15 | Pending |
| 7 | S16 | [Import offline and transfer files](../specs/2026-12-26-offline-first-architecture-design.md#s16-import-offline-and-transfer-files) | `AVA-291` (part) | S09, S12, S14, **T11** | Pending |
| 7 | S18 | [Invitations and members](../specs/2026-12-26-offline-first-architecture-design.md#s18-invitations-and-members) | - | S17 | Pending |
| 7 | S19 | [Billing and creating a workspace](../specs/2026-12-26-offline-first-architecture-design.md#s19-billing-and-creating-a-workspace) | - | S17 | Pending |
| 8 | T27 | Disk space and damaged data | `AVA-380` (part) | S11, S16 | Pending |
| 8 | S20 | [Publishing and server jobs](../specs/2026-12-26-offline-first-architecture-design.md#s20-publishing-and-server-jobs) | - | S16, S17 | Pending |
| 9 | S21 | [No exceptions are left](../specs/2026-12-26-offline-first-architecture-design.md#s21-no-exceptions-are-left) | - | S10, S15, S16, S18, S19, S20 | Pending |
| 10 | S23 | [A full day offline, at full size](../specs/2026-12-26-offline-first-architecture-design.md#s23-a-full-day-offline-at-full-size) | - | S11, S13, S21, S22, **T15, T25** | Pending |
| 11 | T31 | Every feature checked in the real app, on a Mac | `AVA-289` (part) | T16, T24, T27, T29, T36, S23 | Pending |
| 12 | T32 | The release, rehearsed on a Mac, and the handover guide | `AVA-288` (part) | T31 | Pending |
| After T32 | - | Write and deliver the **Data Pages follow-up roadmap** (D7), then repeat affected checks | - | T32 | Pending |
| 13 | T33 | Windows, Intel and the full release proven on GitHub | `AVA-289` | Data Pages delivered and rechecked | Pending |
| After T33 | - | [Final follow-up milestone](#final-follow-up-milestone), one pull request per item | #406, #408 | All other implementation milestones | Pending |
| Last | **U1** | **Needs the owner: accounts, certificates and secrets** | `AVA-288` | The final follow-up milestone. Decision D12 | Pending |
| Last | **U2** | **Needs the owner: merge, production settings and tests on clean computers** | `AVA-288`, `AVA-289`, `AVA-791`, `AVA-659` | U1 | Pending |
| Last | **U3** | **Needs the owner: launch** | `AVA-288` | U2 | Pending |

Bold desktop IDs in an S row are the shell work that the offline design asks for
by capability.

## Dependency Flow

```text
            Desktop app                                Offline core
Wave 1      T01   T02   T03   T34                      S01
Wave 2      T35 (T01, T02, S01) -> T06                 S02   S03
Wave 3      T05 (T34, T35)   T08 (T06, T35)            S04 -> S05   S10
            T14 (T06)
Wave 4      T07 (T05)   T09 (T01, T08)                 S06   S07   S11
Wave 5      T10 (T05, T09)                             S08   S12   S14
            T12   T13   T25   T28     after T09        S09 (T09)     <- joins the shell
Wave 6      T11 (T07, T10)   T29   T36                 S13   S15   S17   S22
            T15 (T13, T14)
Wave 7      T16 (S09, S10, S15)   T24 (S07, S09, S15)  S16 (T11)     <- joins the shell
                                                       S18   S19
Wave 8      T27 (S11, S16)                             S20
Wave 9                                                 S21
Wave 10                                                S23 (T15, T25) <- everything together
Wave 11     T31     every feature, on a Mac
Wave 12     T32     release rehearsal and guides, on a Mac
Follow-up   Write and deliver Data Pages on the desktop, repeat affected T31 and T32 checks
Wave 13     T33     first GitHub desktop builds, Windows, real Intel, macOS 15, release rehearsal
After T33   Final follow-up milestone, one slice per item
------------------- stop before U1 -----------------------------------------
Owner       U1 -> U2 (merge feat/tauri into develop) -> U3
```

Start wave 2 with T35, S02 and S03. T35 brings the packaged driver and host
together before T06. S02 needs T03’s database changes and S03 needs T01’s
package lock. In wave 3, S04 updates the shared store before S05. Keep the
pull and send paths separate. Neither path holds the core lock during a
network request. S09 repeats the 250 ms read and save checks in the packaged
app. S16 needs both the desktop file path through T11 and the offline work
through S12.

### When each offline milestone can start in the app

| Offline milestone | What it asks for | Ready after |
| --- | --- | --- |
| S09 | Host, Session, Profile, Signals, and a script that drives the packaged app | T09 (with T01, T02, T06, T08, T35) |
| S13 | Session, Profile, Signals | S09. No further desktop work |
| S16 | Files, Local data engine | T11 (with T05, T07, T08, T10, T35) |
| S20 | Files | S16. No further desktop work |
| S23 | Everything in one packaged app | T15 and T25 |
| The other 18 | Nothing. They use the test host | At once, in their own order |

S16 waits for T11 because it is checked through the real import screens.

### Work that touches the same files

| Pair | Rule |
| --- | --- |
| S03 and T09 | Both change how clients are created. S03 lands first |
| S06 and T10 | S06 changes how records are edited, one client at a time. T10 keeps its query changes current with those clients |
| S03 and T08 | Both list the calls that go around the shared clients. There is one list. S03 records the exceptions, including chat. T08 uses the same inventory for native requests |
| S10 and T10 | Both empty the browser database. T10 moves dataset files and caches, S10 moves drafts and other small records, and T16 moves the models |
| S14 and T10 | S14 decides where a dataset's current file is. T10 asks that one function |

### Retired milestones

These IDs are not used again.

| Retired | Replaced by |
| --- | --- |
| T04 The local database | S01, S03 and S11. The folder and its lock are T35 |
| T17 Every local change is recorded for sync | S05 |
| T18 Server changes arrive and stay correct | S04 and S13 |
| T19 Local edits reach the server | S05, S06 and S13 |
| T20 Multi-step work saved offline | S12 and S15 |
| T21 Dataset files upload and download in pieces | S14 and S16 |
| T22 Access, maps, comments and plugins offline | S04, S07, S13 and S15 |
| T23 People can see what is synced | S08 |
| T26 Report a problem from the app | T25. It uses the same queue, so it is one milestone |
| T30 Local data survives later schema changes | S11. No schema is frozen, and no file per Postgres migration is needed |

## Cross-Cutting Constraints and External Contracts

### Rules

- **Nothing old to protect.** Desktop is version 0.0.0 and nobody has signed in
  to it. Until 0.1.0 no milestone keeps old behavior or data for its own sake.
  Data protection starts with the first signed test version, because S11 is done
  by then.
- **Works offline by default.** A feature needs a connection only when a network
  is strictly required, and then it says so before the person starts.
- **Offline support is automatic.** A feature built on the standard models and
  clients works offline without code of its own. The offline core checks this.
- **The native side holds the session** and is the only path to Supabase. The
  window never receives a token.
- **Web changes come only from the offline design.** T milestones do not change
  what the web app does. Some S milestones do, on purpose: edits name the record
  they change, conflicts keep both versions, dataset files have versions, and
  the privacy log shows only the signed-in person's entries.
  Every milestone runs the web tests of what it touches.
- **No production changes.** Milestones may add server code and migrations on
  `feat/tauri`. They only add. None reaches staging or production before the
  owner merges in U2.
- **Test-only parts stay out of releases.** A check refuses a release build that
  contains the test driver, a password form, test credentials, a development
  address or a relaxed setting.
- **Only the owner writes to production Supabase.** The handover includes exact
  commands and click paths.

### How the branch works

- Push each milestone branch and open a pull request into `feat/tauri`. For a
  stack, target the parent milestone's branch. **Never target `develop` or
  `main` with a milestone pull request.**
- **Each merge requires the owner's approval of that pull request.** Publishing
  or stacking work needs no separate push approval. Only the owner merges
  `feat/tauri` into `develop`, in U2.
- The [develop pull request workflow](../../.github/workflows/pr-develop.yaml)
  only runs for that base branch. Run its applicable suites locally on the
  exact published head of each milestone pull request, including stacked ones.
  Run end-to-end specs one at a time. Repeat on a changed head.
- **No GitHub desktop builds before T33.** On `feat/tauri`,
  `.github/workflows/desktop-tauri-spike.yaml` is manual only. Leave it idle
  until T09 removes it. T32 rehearses the release locally.
- Check `develop` between phases. Bring it into `feat/tauri` before each wave
  and before a milestone that changes the database or a shared screen. Update
  affected designs and plans, run local checks and fix breakage before new work.
- A milestone that changes the schema or local Supabase settings first gives its
  worktree its own stack, as the [rules](../rules/local-supabase.md) say. That
  includes T03, T06 and T14.
- `develop` keeps the Electrobun app until U2.

### Outstanding changes

If a milestone still needs changes at the review limit, **open its pull
request anyway** and list the outstanding items. Track them across milestones.
After T33 and all other implementation work, address that list in **one extra
final milestone**, with **one slice and one pull request per item**. Recheck
each fix. The same target and owner approval rules apply to every pull request.
The [final milestone](#final-follow-up-milestone) lists the current items.

### Where each target is checked

| Target | Until T33 | From T33 |
| --- | --- | --- |
| Apple Silicon Mac | Built and run on the development Mac in every milestone | Also on GitHub |
| Intel Mac | Through Rosetta on the same Mac, in T01, T34, T05, T07 and T29, and once before T33. Other milestones do not change native libraries | On a real Intel Mac at GitHub |
| macOS 15, the oldest supported version | Run in every milestone if the development Mac has it. Otherwise the app only declares it | At GitHub |
| Windows 11 x64 | Compile-only check from T01. **Never run** | At GitHub |

The build machine can be a Mac on macOS 15 or 26. On macOS 15 every milestone
also checks the oldest supported version, and checks that need macOS 26, such as
running the real offline AI model, go to [Checks that wait](#checks-that-wait).

**Until T33, a criterion that names all targets or both systems is checked on the
development Mac and again on every target in T33.** No earlier milestone relies on
a GitHub run.

### How the app is tested

| What | Tool |
| --- | --- |
| The packaged app, automated | WebdriverIO with `@wdio/tauri-service` and the driver it embeds in the app |
| Interactive checks in the real app | Short scripts through the same driver |
| The web layer, in a browser | Playwright, headless |
| Native menus, system dialogs, and anything that cannot be driven the same way each time | Direct interaction with the system |

### Checks that wait

Each line names the milestone, the check, why it could not run and where it runs
later: T33 if GitHub can do it, otherwise U2. A milestone with a line here counts
as done for the work that depends on it.

| Milestone | Check | Why it waits | Runs in |
| --- | --- | --- | --- |
| T01 | Pin the test driver’s transitive dependencies and compare lockfiles from two fresh checkouts | The staged build reuses its local lockfile | T33, before enabling native checks |
| T02 | Repeat denied host calls through the packaged driver on all targets | The host and driver were built separately | T33 |
| T02 | Check window placement at 100% and 150% scale, mixed displays, maximized state and restart | Requires Windows and changes to the display setup | T33, with physical display checks in U2 if needed |
| T02 | Drag the title bar with a real pointer | Needs direct interaction | U2 |
| T02 | Check the window on real Intel hardware and macOS 15 | Local Intel checks use Rosetta | T33 |
| T34 | Build the Windows kit and run its offline check. Repeat the Intel check on hardware | Requires the native runners | T33 |
| T35 | On Windows x64 as a standard user, check owner-only access, exclusion from indexing, refusal of a second process and of reparse points, recovery after deleting a profile with a file open, faults at each file publication step, network change signals, and that the app can start listening for wake. Repeat the folder checks with the app started from PowerShell 7. Check that the window still opens when only this user can read the app folder. Repeat the Mac checks on real Intel hardware and macOS 15 | Requires the native runners | T33 |
| T35 | Put a Mac and a Windows PC to sleep, then wake them. On each, an open profile must receive exactly one wake signal. On the Mac, Spotlight must find an ordinary file and must not find one in the private profile folder | Nobody can put a GitHub computer to sleep and wake it. The Spotlight check needs an active index | U2, with a build that has the test driver, apart from the clean installs |

### Checks every milestone passes

- Tests are written first, in Rust or TypeScript, for each new behavior.
- Once T01 has landed, all its local checks pass, and the milestone's main flow is
  driven in the real packaged app.
- Code that only Windows runs is written with the milestone, passes the
  compile-only check, and is listed for T33.
- New text goes through Lingui. New screens work by keyboard and in a
  right-to-left language.
- Before changing what a person sees after a failure or the code that decides
  it, read the [error message rules](../rules/error-messages.md). For copy,
  follow the [translation rules](../rules/i18n.md) and [design guide](../../DESIGN.md).
  Test the failed action, the known reason and the next step. If the result
  is uncertain, say what the app could not confirm.
- Offer a one-click fix whenever the app can determine it without more input,
  verify it with the failed check, and apply it with permission and without
  losing work. Explain the change and wait for a click. Otherwise give
  instructions. Offer retry only when repeating the action can safely work.
- No token, password, SQL text or dataset content appears in logs or error
  messages. Tests plant marker values and search for them.

**Crosswalk access.** Apply the [same visibility rules offline](../specs/2026-12-26-offline-first-architecture-design.md#crosswalks-with-limited-access).
S02 to S04 cover the policies, catalog and pull. S07 and S09 carry them into
local reads, S13 removes revoked data and S15 preserves unseen data on save.
Check imports in S16, exports in T12 and the full flow in S23 and T31.

### Working beside Data Pages

The [Data Pages work](../specs/2026-12-25-data-pages-design.md) runs at the same
time on `develop` and is not part of this roadmap (D7). This roadmap keeps today's
dashboards. Each merge from `develop` can bring page changes and new tables. The
offline core lists new tables by itself (S03), and the merge fixes what broke.

**After T32 and before T33, write and deliver the follow-up roadmap** that
replaces dashboards in the desktop app with Data Pages. Its plan is approved on
the owner's behalf. Proceed without another planning approval. The pull requests
still need individual approval to merge.

Repeat the affected T31 and T32 checks before T33. Include publishing, exports,
offline work and the M18 paths for adding a saved map from chat to an open
editor or a closed page. Preserve translated confirmations for each target.
Check that retrying a card still adds only one block,
even when the block sits inside a container. Carry the new user guide into
the new editor (PX6).

### Facts that shape the plan

| Fact | Effect | How it is known |
| --- | --- | --- |
| The Mac web view cannot run the web app's service worker, and does not promise to keep browser storage | Data and AI models are kept as files (T10, T16, T35) | Tested on macOS 26.3 |
| WebGPU works in the Mac web view on macOS 26 | Offline AI works there and not on macOS 15 (T16) | Same test. A full model was not run |
| A Mac sandbox can confine DuckDB to one folder, without a network, at almost no cost | The query helper needs no special Apple service (T05) | Tested with DuckDB 1.3.2 on macOS 26.3 |
| A hardened Mac app refuses DuckDB's ready-made map file, unless one protection is off | T34 and decision D10 | Tested with 1.3.2 and 1.5.5 and a local signature |
| DuckDB's Rust package cannot build in the map extension by itself | DuckDB is built separately, once per system (T34) | Read from the 1.5.5 package |
| The old rule "one read-only `SELECT`" would refuse `PIVOT`, `EXPLAIN` and several reads in one run, which the web accepts | Desktop uses the web's SQL check (T10) | Tested with the app's analyzer |
| Tauri, links, dialogs, the Windows credential store and AppContainer compile for Windows on the Mac | A compile-only check from T01 | Tested. The updater also needs a Windows C compiler |
| Updater 2.13.2 and later restores the app if a Mac update fails. 2.14 checks the package again before installing | T28 uses the official updater as it is | Read from its source and change log |
| Supabase Auth accepts an app link as the exact return address and requires PKCE | No relay server is needed (T14) | Read from its source. T06 proves it |
| A newly signed Windows app is flagged at first. Store apps are not | Decision D12 | [Microsoft](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation) |
| The Store accepts our own installer if it is signed, silent and downloads nothing | T29 builds that form too | [Microsoft](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msi/app-package-requirements) |
| The production release refuses a database migration dated before the last one it applied. The staging release accepts it and runs it after the newer ones | Before the merge in U2, the owner compares the order of the migrations with both environments and chooses how to release them. The T32 guide has the steps | Read from the workflows |
| Pushing to `develop` starts the staging release | In U2 the owner holds the new web pages until the database migration finishes | Read from the workflows |
| GitHub ends Intel Mac runners in fall 2027 | Intel checks need another home after that | [GitHub notice](https://github.blog/changelog/2025-09-19-github-actions-macos-13-runner-image-is-closing-down/) |

## Decisions

The owner updated D1 and D7 on 2026-12-29. The remaining decisions from
2026-12-26 stand. No decision is open.

| ID | Decision | Answer | Other options | Needed before |
| --- | --- | --- | --- | --- |
| D1 | How do milestones reach `develop`? | **One pull request per milestone into `feat/tauri` or its parent milestone's branch.** Each merge needs the owner's approval of that pull request. Only the owner merges `feat/tauri` into `develop`, in U2 | Separate requests into `develop`. A single request for all milestones | T01 |
| D2 | How do cloud features work when the window has no token? | **All Supabase traffic goes through one narrow native path.** Existing screens work without a rewrite | A native command for each feature. A token in the window | T08 |
| D3 | How does a person sign in when captcha is on? | **In the browser, with PKCE, and then back to the app.** The only sign-in in a release build. A password path may exist for tests until T14 | Captcha inside the app. No captcha on desktop | T14 |
| D4 | Which engine runs offline AI? | **The web app's engine where the computer supports it, and a clear message elsewhere.** A desktop-specific assistant is later work (`AVA-988`) | A native engine. No offline AI at launch | T16 |
| D5 | What works offline in the first version? | **Everything,** through one shared layer that new features get by themselves | Only the mirrored tables. Everything except sharing, invites, roles and billing | S04 |
| D6 | What happens when two people changed the same thing? | **The later arrival wins, and the other version is kept and shown.** A smarter merge is later work (`AVA-987`) | The latest device clock wins. Always ask | S06 |
| D7 | How is this ordered against Data Pages? | **Write and deliver the separate roadmap after T32 and before T33.** Its plan is approved on the owner's behalf. Repeat affected T31 and T32 checks before T33 | Wait for Data Pages. Pause Data Pages | - |
| D8 | What is the oldest supported macOS? | **macOS 15,** the oldest version GitHub can test | macOS 14. macOS 13 | T02 |
| D9 | How is the packaged app tested? | **WebdriverIO with Tauri's embedded driver, locally until T33.** Playwright for the web layer, computer use for the rest | Only check that it starts. A driver of our own | T01 |
| **D10** | How do map calculations ship on the Mac? | **Build the map extension into DuckDB.** If neither a static build nor our own signed library works, the backup is to turn off library validation for the confined query helper only, and download DuckDB's own signed map file at first sign-in and with updates. It needs the owner's approval, asked in U1. Until then, work continues on local builds with that one protection off | A library signed by our team. The browser engine. Re-signing DuckDB's file, no longer recommended. A server, rejected. [Compared here](../specs/2026-08-11-tauri-desktop-migration-design.md#map-calculations-on-the-mac-d10) | T34 |
| D11 | Must every downloaded plugin run in the sandbox? | **Withdrawn, not an owner choice.** The approved [plugin design](../specs/2026-11-06-plugin-ecosystem-design.md#decisions) already says that plugins from the Avandar team run inside the app and all others run in the sandbox. Desktop does the same | - | - |
| D12 | Where do people get the Windows app? | **The Microsoft Store as the main link, and the same signed app on our site** for organizations that block the Store | Only our site: simpler to run, but new downloads show a warning until Microsoft has seen enough of them. A Store-only MSIX package: Microsoft signs it, but Tauri does not make one | U1 |

These belong to the offline design:

| ID | Decision | Answer |
| --- | --- | --- |
| O1 | How long may the app work without checking online? | **Decided: 7 days.** Limits per workspace and person are later work (`AVA-989`) |
| O2 | Do prepared shares, invitations and purchases run by themselves after reconnecting? | **Decided: the person confirms online.** Changes that only remove access run by themselves |
| O3 | How long is a replaced version kept? | **Decided: until someone reviews it, then 30 more days** |
| O4 | Who can see a replaced version? | **Decided: the two people involved.** Widening it later changes one rule |

**If the build fails and the owner then chooses the backup in D10,** these change and nothing else does:

| Milestone | Change |
| --- | --- |
| T34 | Proves the exception and the download instead of the build |
| T05 | Starts the helper with that one exception |
| T10 | Downloads the map file, and explains that maps are not ready until it is there |
| T29, U1 | Check that Apple accepts the helper with the exception |

Three more choices need accounts and wait for the end: the Windows signing
provider, the publisher name that people see (both in U1), and the first public
version number (U3). Updates come from GitHub Releases.

### Made for the owner

These decisions fill gaps in the designs. The owner can change them. They
are separate from the owner's decisions above.

| ID | Question | Recommendation and reason | Decision made for the owner | Alternatives set aside |
| --- | --- | --- | --- | --- |
| PX1 | Where is consent signed? | Sign in Rust to keep the web screens and server check | As recommended. T08 uses a one-use handle under the [consent rules](../specs/2026-08-11-tauri-desktop-migration-design.md#desktop-consent-px1) | Signing in the window would give it a credential. A new server exchange duplicates the protocol |
| PX2 | Where does the Maps link go? | Leave the current editor mounted to keep undo history and selection | As recommended. T13 opens a [Maps sheet](../specs/2026-08-11-tauri-desktop-migration-design.md#the-maps-sheet-px2) over any view | Restoring a cached view risks lost work. A second window falls outside scope. A web link fails offline |
| PX3 | When can offline charts and maps save? | Wait for S15 so each uses the final conditional write | As recommended. T16 and T24 move to wave 7 | Building on S09 alone and checking both later would need a temporary save path |
| PX4 | How can T33 check its own unmerged commit? | Check the pushed commit twice before merge | Use a branch pattern in place of the suggested single branch, so later fixes get the same checks | A pull request trigger also starts on forks and normally tests a merge. Manual dispatch depends on the default branch. A single name only covers T33 |
| PX5 | How does the app know a record was deleted? | Check access at deletion and keep a record without content | Keep the [access facts](../specs/2026-12-26-offline-first-architecture-design.md#proof-of-deletion-px5) too, since the original row disappears | A trigger per table with a list of recipients multiplies work and freezes membership. Absence alone cannot prove deletion. Never impersonate another person |
| PX6 | What can a new user learn offline? | Keep the three steps that work offline | As recommended. Only publishing waits for a connection and server confirmation | Hiding the guide entirely or showing it only online loses those steps |

## Part 1: Foundation

## T01: Build, Run and Test the Real App on One Mac

- **Outcome:** One command builds the desktop app on the development Mac, opens it, clicks
  through it and reports the result. The same driver supports interactive checks.
- **Dependencies:** None. It uses the trial app that exists today.
- **In scope:**
  - Building and opening the Apple Silicon app, and the Intel app through Rosetta.
  - Automated tests of the packaged app with Tauri's official test service, starting with one
    launch test. A failure leaves a screenshot and logs.
  - Short scripts to open the app, read it, click, type and take screenshots
    through the same driver.
  - One command for all local checks: desktop unit tests, Rust tests, formatting, lint and
    type-checking, including the desktop scripts that no check reads today.
  - A compile-only check of the Rust code for Windows.
  - A check that the test driver is absent from release builds.
  - A short guide that says which tool to use for what.
- **Out of scope:** Any GitHub run or workflow file (T33). Running anything on Windows (T33).
  Signing (T29). Product behavior.
- **Acceptance criteria:**
  - From a fresh checkout on the development Mac, the documented commands build, open and test
    both Mac versions.
  - The launch test fails when the app is made to crash at startup.
  - A deliberate type error, Rust warning, Windows-only Rust error or failing test each fails
    the local checks.
  - A release build that contains the test driver is refused.
  - The guide alone is enough to open the app, click a button, read the result and use a native menu.
- **Readiness & verification:** The development Mac with Xcode and Rosetta. The Intel Rust target
  must be added first. The compile-only check may need a Windows C compiler for the updater.
- **Deferred to milestone spec:** How the driver is left out of releases, build times and caching.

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
  - A desktop entry that chooses the native side before any client is loaded.
  - Typed operations and ordered events between the window and the native side, with
    one shared error format. This is the **Host** port for the offline core.
  - A startup status for each native part, with translated recovery screens.
  - The least permissions the window needs, and a content policy that names each
    allowed source.
  - A question before closing or quitting with unsaved work or a running import.
- **Out of scope:** What the native parts do. Links that open the app (T14).
- **Acceptance criteria:**
  - The packaged app shows the sign-in screen and correctly reports that it is
    running on the desktop.
  - A second launch leaves one app running and focuses its window.
  - Fail each native part in a test. Its message explains what to do while the
    rest of the app works. Check both a temporary failure with retry and a
    failure that needs the person's help first.
  - The window cannot call an operation outside the reviewed list, open a file, or
    run a command. A second window or an inner frame can call none.
  - Events arrive in order, and a window that missed some is told so.
  - Quitting with unsaved work asks first, and choosing to stay keeps the work.
- **Readiness & verification:** Rust tests, contract tests, and the T01 driver once
  both milestones are on the branch. Check native menus directly.
- **Deferred to milestone spec:** Menu contents, the operation list format, and the
  exact content policy. The policy may allow the browser DuckDB until T10.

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
- **Readiness & verification:** Its own local Supabase, because this adds a
  column. It reaches production with the release in U2.
- **Deferred to milestone spec:** Where each build reads the commit and the column
  design.

## T34: DuckDB With Maps, Working in a Hardened Mac App

- **Outcome:** One DuckDB with every part the app needs, including map calculations, runs in
  a hardened Mac program with no network. The largest technical doubt on the Mac is settled
  before anything depends on it.
- **Dependencies:** None. Decision D10.
- **In scope:**
  - A repeatable build of DuckDB with `parquet`, `json`, `icu` and `spatial` inside, for both
    kinds of Mac. It is stored by version and digest, so an ordinary app build does not repeat it.
  - A small test program that uses it, with Apple's hardened mode on and library validation on.
  - The map projection data that offline calculations need.
  - The size, the build time, and the licence notices. GEOS is under the LGPL, so also the
    published steps to rebuild and relink it.
  - The written Windows build steps, for T33.
- **Out of scope:** The confined helper and the app itself (T05). Excel. Any other extension.
- **Acceptance criteria:**
  - With an empty home folder and the network off, the test program reads Parquet, extracts
    JSON, groups by month in a time zone, transforms coordinates, intersects areas and makes
    a buffer. The results match DuckDB's ready-made version.
  - It cannot install or load any other extension.
  - It passes strict signature checks with a local signature, on Apple Silicon and through Rosetta.
  - A second build from the same inputs gives the same list of parts and versions.
  - The report compares size and build time with the backup of D10.
- **Readiness & verification:** The development Mac. No certificate. The check for a real Apple
  team waits for U1.
- **Deferred to milestone spec:** The build recipe and where the finished library is kept. If it
  cannot be linked in, try a library signed by our team, write down why, continue with library validation off for the query helper in local builds only, and leave the backup for the owner to approve in U1. A release build stays refused until then.

## T06: Stay Signed In and Reopen Offline

- **Outcome:** Once signed in, a person stays signed in across restarts and can open the
  app without a connection. The native side owns the whole session.
- **Source issues:** `AVA-369`.
- **Dependencies:** T02, T35.
- **In scope:**
  - **First, a short proof** that local Supabase's OAuth server gives this app a session that
    works: sign in with PKCE and an app link, refresh, data access rules, file storage and one
    server function. If not, use the backup in the proposal.
  - The renewal token in the Mac Keychain or the Windows Credential Manager, only on this
    computer. The access token in memory only.
  - A stored identity, separate from any token.
  - One owner of session renewal, at start, on wake and on reconnect.
  - The states the offline core needs: signed out, renewing, online, offline with a known
    person. A rejected session is reported apart from a failed connection. This is the
    **Session** port, together with T08.
  - Signing out, online and offline.
  - A password path for tests, until T14 replaces it.
- **Out of scope:** The browser pages (T14). How long an offline person is trusted (S13).
- **Acceptance criteria:**
  - Sign in, quit, turn the network off, reopen: the app reports the same person, offline.
  - With the network back, the session renews without a sign-in screen.
  - A session the server has cancelled leads to the sign-in screen. A network
    failure, a proxy error and a server error do not.
  - Twenty requests at once cause one renewal.
  - Signing out removes the renewal token and the stored identity, online and offline.
  - The access token is never written to disk. Neither the window nor the logs ever contain
    a token.
  - If the credential store is locked or refuses access, explain how to
    restore access and let the person retry when that can work.
- **Readiness & verification:** Its own local Supabase, because the proof changes its settings. A
  fake sign-in server for failures. The real Keychain in a separate test with one stable test
  signature. The Windows Credential Manager is first used in T33.
- **Deferred to milestone spec:** What the stored identity contains.

## T35: A Private Folder, Safe Files and App Signals

- **Outcome:** Each person has a private place on the computer. A file there is complete or
  absent, never half written. The offline core learns when the app starts, wakes, reconnects
  or closes.
- **Source issues:** `AVA-370` (part).
- **Dependencies:** T01, T02 and S01 for the signal comparison.
- **In scope:**
  - The first packaged check with both T01 and T02. Check the first screen,
    the signed-out action and single-instance focus with the driver attached.
    Verify the host’s startup, reload, quit and restart paths.
  - The **Profile** port: one folder per project and person, held by one process. Open, lock,
    close and delete it. Keep it out of backups and search where the system allows.
  - The local part of the **Files** port: private temporary file, length and digest, flush,
    publish under a permanent name, free space, delete.
  - The **Signals** port: start, foreground, wake, network change, before close, before update.
  - A separate folder and identity for development and for tests.
  - A settings file for small preferences, such as language and panel sizes.
- **Out of scope:** What is stored in the folder (S milestones, T05). Upload and download (T08).
  Deciding when to lock (S13).
- **Acceptance criteria:**
  - Two people on one computer get two folders. A second copy of the app cannot open a folder
    that is in use.
  - Stopping the app at every step of a file write leaves the old file or none.
  - A name that tries to leave the folder is refused. Folder names with spaces and accented
    letters work.
  - Only the person's own system account can read the folder.
  - Deleting a folder while a file in it is open finishes at the next start.
  - Each signal arrives in the test host and in the packaged app, including a real sleep and wake.
  - When one part takes ten seconds to start or retry, the window shows content
    within two seconds. Other parts work and the app can quit.
- **Readiness & verification:** Rust tests with faults, a small test disk, and the T01 driver.
- **Deferred to milestone spec:** Folder layout and the exact Windows calls.

## T05: Datasets on Disk, Queried by Native DuckDB

- **Outcome:** A dataset stored as a file on disk can be queried by native DuckDB after a restart
  and without a connection, from a process that can do nothing else.
- **Source issues:** `AVA-368` (part), `AVA-370`.
- **Dependencies:** T34, T35.
- **In scope:**
  - The helper process with the DuckDB from T34, confined by the Mac's sandbox, and the Windows
    version of the same.
  - One temporary database per query session, with exactly the approved files, no outside
    access and locked settings.
  - Limits on memory, threads, scratch space, result size and time. Cancelling. Starting again
    after a crash.
  - Typed results in pages.
  - The query half of the **Local data engine** port.
- **Out of scope:** Importing (T07). Moving the screens over (T10).
- **Acceptance criteria:**
  - A stored Parquet file gives the same answers before and after a restart with
    the network off.
  - From inside the helper, with the SQL check deliberately removed, a query cannot read a file
    outside the open workspace, write outside its scratch folder, reach the network, start a
    program, load an extension or change a setting.
  - A query for one session cannot read a file that was approved only for another.
  - Cancelling while a query starts or runs leaves no late result. Cleanup finishes
    before its connection is reused, and the next query runs normally.
  - Large whole numbers, decimals, dates, times, text and empty values match the
    in-browser DuckDB. One difference is intended. When a query turns a moment with a
    time zone into a local date or time, the desktop uses the computer's real time zone.
    The browser engine leaves out summer time and offsets that are not whole hours.
  - A file larger than the memory limit is sorted and grouped with bounded, recorded memory.
  - A long query can be cancelled. A query that exceeds a limit fails with a clear error, and one
    that crashes the helper leaves the app running and the next query working.
- **Readiness & verification:** Rust tests on the development Mac, both Mac versions, and shared
  sample files. Windows confinement is first run in T33.
- **Deferred to milestone spec:** The limits, the sandbox profile, and the choice of the Windows
  package after a review of its code.

## T07: CSV, Excel and Parquet Files Import Natively

- **Outcome:** CSV, Excel and Parquet files become datasets on disk without the
  internet and without filling the window's memory.
- **Source issues:** `AVA-368` (part).
- **Dependencies:** T05.
- **In scope:** Choosing a file through the system dialog. CSV detection and
  options. Excel sheets, headers, dates and mixed columns, without the DuckDB
  Excel download. Progress and cancel. The import half of the **Local data engine**
  port.
- **Out of scope:** The Add data screens and PDF tables (T11).
- **Acceptance criteria:**
  - A shared set of sample files gives the same columns, types and rows as the web
    app. Excel columns follow the types of `AVA-356`. Every intended difference is
    written down. The desktop also reads CSV files in UTF-16, refuses a CSV with
    invalid characters or a broken quotation mark instead of dropping rows, and
    opens larger workbooks.
  - The samples include accented text, several encodings, empty cells, several
    sheets, dates from both Excel date systems, and broken files.
  - A 1 GB CSV imports with a bounded, recorded amount of memory.
  - A workbook that unpacks to an extreme size is refused without filling memory.
  - The window cannot ask for a file that the person did not choose.
  - Cancelling removes the partial result.
- **Readiness & verification:** Rust tests on the development Mac with sample files. Check the
  system file dialog directly.
- **Deferred to milestone spec:** Rules for guessing Excel types and very large
  workbooks.

## T08: All Cloud Traffic Goes Through the Native Side

- **Outcome:** Every existing online feature works on the desktop, because its
  requests travel through the native side with the person's session.
- **Source issues:** `AVA-285` (part).
- **Dependencies:** T06, T35.
- **In scope:**
  - One native request function behind the existing Supabase client: tables, procedures,
    server functions, file storage, and streamed chat answers.
  - Both [hosted chat requests](../specs/2026-08-11-tauri-desktop-migration-design.md#hosted-chat).
    Include the stream that currently looks up a browser session separately, the
    ordinary message request and the consent checks used by chat, dictionary
    suggestions and PDF table assistance.
  - A generated list for Avandar's own project. The window cannot request sign-in
    or credential routes. Rust alone obtains the consent secret (PX1).
  - Cancelling, timeouts, and one retry after a renewed session, only where a repeat is safe.
  - Saying whether a failed request was never sent or has an unknown result.
  - Uploads and downloads straight between disk and network, in pieces that resume. This
    completes the **Files** port.
  - The computer's own proxy settings and trusted certificates.
  - A list of every cloud call in the app, with a check that fails when a new one bypasses the path.
- **Out of scope:** Working offline (S milestones). Google and billing pages (T15). When a file
  is sent (S16).
- **Acceptance criteria:**
  - In a desktop run against a local Supabase, the workspace list, members,
    permissions, sharing, invites, subscription state, maps, comments, activity,
    crosswalks, dictionaries, concepts, geocoding and plugin installs all load and
    save, with no change to their screens.
  - The window can neither fetch the consent secret nor receive a signed acknowledgement. A handle is refused before sending if it was used, is over five minutes old, belongs to another person, workspace or wording, or sits in any other field. The server accepts the native acknowledgement in all three requests (PX1).
  - A streamed answer appears word by word. Stop the turn or switch chats during
    session renewal, a request or a stream. No late reply, card, query or edit
    appears. A cancelled request is never replayed automatically.
  - Pick an answer whose visible label differs from the value approved for
    sending. Both hosted paths, follow-ups and title requests use the approved
    value. The label stays in the local transcript.
  - Adding a dataset mid-chat leaves the original SQL aliases intact. Both
    hosted paths handle saved-map requests for the active workspace. Distinguish
    an unavailable map from a failed connection.
  - A 200 MB upload and download each survive a dropped connection and a restart, arrive
    identical, and never sit whole in memory.
  - A request to any other address, table or route is refused, and so is a session header
    set by the window.
  - With the network off, each call quickly returns a typed offline result.
    A lost session never looks like an empty list. If a write may have reached
    the server, the app says it could not confirm the result. It never
    suggests a retry that could duplicate the change.
  - It works through a local test proxy that uses a private certificate.
  - Crosswalk reads and saves respect dataset access. Preserve the complete mapping
    result, the separate editor checks and the visibility information returned by a
    save.
  - A dashboard block can arrive with empty reply text. The app supplies a translated
    confirmation when needed and preserves existing prose and query results.
- **Readiness & verification:** A local Supabase, a fake model server for chat, and a
  local proxy.
- **Deferred to milestone spec:** How the list is generated, and how streams cross to the window.

## T14: Sign In Through the Browser

- **Outcome:** A person signs in on the web page, where captcha already works, and lands back
  in the desktop app, signed in. This is the only way to sign in to a release build.
- **Source issues:** `AVA-791`.
- **Dependencies:** T06.
- **In scope:**
  - Avandar's own link type that opens the app, and the return with PKCE.
  - The web page that shows the account, asks to continue to the app, and keeps an **Open
    Avandar** button.
  - Creating an account, resetting a password and confirming an email, all on the web page.
  - What the app shows while waiting, and when the browser never comes back.
  - Removing the password path, and letting automated tests sign in through the browser flow.
- **Out of scope:** Google and billing (T15). New ways to sign in.
- **Acceptance criteria:**
  - With captcha switched on in a local Supabase, using Cloudflare's test keys, a person can
    sign in, sign up and reset a password, starting from the desktop app.
  - A return link that is reused, expired, changed or not asked for is refused.
  - Another program that receives the link cannot get a session from it.
  - If the first launch of the app is blocked, the button on the page finishes the sign-in.
  - A link opens the app when it is closed, and reuses the window when it is open.
  - After signing in this way, the app reopens offline as T06 describes.
  - No build has a password form or a password operation any more. A check refuses one.
- **Readiness & verification:** Its own local Supabase with captcha on. The app must be
  installed in the Applications folder of the development Mac. Links on Windows are first
  checked in T33, and the real captcha in U2.
- **Deferred to milestone spec:** The design of the web page, and how long an attempt lasts.

## T09: Switch to Tauri and Remove Electrobun and Bun

- **Outcome:** There is one desktop app, built with Tauri. A computer without Bun can
  install, run, test and package it. The offline core can now join it (S09).
- **Source issues:** `AVA-285`.
- **Dependencies:** T01, T08.
- **In scope:**
  - Connect editor state to the closing question. Cover the Mac’s Dock, keyboard,
    window button, scripted quit and logout. If no safe system hook covers these,
    get a decision before T09 ships. Recheck after the T28 upgrade.
  - Pointing every desktop client at the Tauri side. Until S09, all of them work online only.
  - Removing Electrobun, Bun, the one-time copy of tables, their tests, scripts, types and
    exceptions, and the old trial workflow.
  - One command for local development, an updated README, and a testing guide that
    replaces the [Electrobun testing strategy](../specs/2026-05-14-testing-strategy.md).
- **Out of scope:** Moving queries to native DuckDB (T10). Sync (S milestones).
- **Acceptance criteria:**
  - In the packaged app: sign in, see the workspace, open the data manager, open a dashboard,
    sign out.
  - Every screen in the navigation opens without a missing-table error.
  - In an online dashboard chat, both hosted paths can offer a readable saved
    map. Check the desktop prompt selection, request flag and map lookup
    together. Changing only the transport leaves this feature disabled.
  - A script drives the packaged app against local Supabase, ready for S09.
  - The desktop app installs, tests and packages in an environment where Bun cannot be
    found.
  - A search of active desktop code finds no Bun or Electrobun reference.
  - The web suites pass unchanged.
  - Open a crosswalk through the temporary online adapter. Its mappings match the web
    for the same person, including when the list exceeds the normal row limit.
  - With a dashboard edit pending, closing or quitting asks first. Choosing Stay
    preserves the draft, selection and undo history. After a save, closing needs no
    confirmation.
- **Readiness & verification:** The T01 checks, a local Supabase and the seed user. S03 should
  land first, because both change how clients are created.
- **Deferred to milestone spec:** The order of removal and which old tests become Rust
  tests.

## Part 2: The Product on the Desktop

## T10: Every Screen Queries Native DuckDB

- **Outcome:** Dashboards, the data explorer, maps, cases, chat and publishing all
  query native DuckDB over files on disk. Data no longer depends on browser
  storage.
- **Dependencies:** T05, T09.
- **In scope:**
  - A native version of the query interface that the whole app already shares.
  - Keeping fetched and imported dataset files on disk, with the same freshness and
    cleanup rules as the web cache.
  - The web's own SQL check, so that a person, the AI or a plugin can run what the web accepts.
  - Named operations for product code that builds temporary tables.
  - Stopping the in-browser DuckDB and the service worker.
  - Reopening the Explorer's last query and chart after a restart.
- **Out of scope:** The Add data screens (T11). Offline copies of dashboards and other records
  (S09 and later). Drafts, chats and other small records (S10), except the Explorer's last
  query. Map backgrounds offline (T24).
- **Acceptance criteria:**
  - The app's existing query tests pass against both engines, and every intended
    difference is written down.
  - A shared list of SQL that the web accepts also runs here: `SELECT`, recursive `WITH`, `FROM`
    first, `VALUES`, `DESCRIBE`, `SUMMARIZE`, `EXPLAIN`, `PIVOT` without fixed values, `UNPIVOT`,
    and several reads in one run. What the web refuses is refused.
  - Stopping chat cancels its own query, value lookup or chart check. If a
    query is already on screen in the Explorer, chat stops waiting and the
    Explorer keeps running it. Adding a saved map block runs no SQL.
  - After a restart, with file downloads blocked, a dashboard, an explorer table and a map that
    were opened before show the same data from disk.
  - After a restart, the Explorer reopens the last query and chart of the same person in the same
    workspace. After **Reset**, or when the dataset can no longer be read, it opens empty.
  - A query for a public page cannot read a private file with the same dataset ID.
  - Clearing browser storage loses no dataset.
  - A dataset larger than the web app can open is queried successfully, with memory
    recorded.
- **Readiness & verification:** T01 driver, sample datasets and a local Supabase.
- **Deferred to milestone spec:** How large results stream to charts.

## T11: Add Data From Files on This Computer

- **Outcome:** People add CSV, Excel, Parquet and PDF data through the normal screens,
  by choosing or dropping files, and imports run natively.
- **Dependencies:** T07, T10.
- **In scope:** The Add data flow, including several files, previews, column settings,
  type changes and replacing a dataset's file. Dropping files on both systems. PDF
  tables. Clearly ending an import after a restart.
- **Out of scope:** Saving the dataset's record offline and uploading the result, which are S16.
  Shapefiles, which have their own spec.
- **Acceptance criteria:**
  - Each file type is imported through the screens in the packaged app, by choosing and
    by dropping. With the network off, everything up to saving works.
  - Preview, final dataset and web result match for the shared sample files, apart
    from the differences that T07 wrote down.
  - PDF table selection works offline. Online assistance uses the exact region
    text approved by the current person in this workspace, along with figures
    already extracted. Declining sends nothing. The PDF stays on the computer.
  - Closing the app during an import leaves either a finished file or none, and says
    which.
  - When a file is locked, moved or unreadable, explain the next
    step for that cause.
  - Dragging inside the dashboard editor still works on both systems.
  - If startup fails during an import, the recovery page still offers Stay and Quit.
    Once the import ends, a previous question cannot block the next close.
- **Readiness & verification:** T01 driver and the T07 sample files. Automated tests supply the
  chosen file at the native edge. Check the real dialog and a real drop directly.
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
  - If the disk is full, explain how to make space. For a read-only folder,
    suggest choosing a writable folder. Keep the existing file in both cases.
  - Dashboard and map PDFs match the web versions page by page, within a set tolerance.
  - Export a crosswalk mapping online and after an offline restart. The CSV includes
    only the permitted datasets and their mappings.
- **Readiness & verification:** T01 driver, with the save location supplied at the native
  edge. Check the real Save dialog directly.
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
  - A written decision for each outside service: map backgrounds, address search, the feedback
    widget, captcha and Google.
  - Map backgrounds from a custom address, fetched by the native side as images only.
  - Copy buttons, including images, and context menus.
- **Out of scope:** Flows that come back to the app (T14, T15).
- **Acceptance criteria:**
  - A crawl of every link in the app shows that none replaces the app window.
  - Every copied or shared link starts with the web address and opens in a browser.
  - The [Maps link from chat](../../src/components/ChatPanel/ChatThread/MarkdownTextPart/MarkdownTextPart.tsx)
    preserves the workspace, the `datasetId` selection and unsaved dashboard
    edits. It opens the Maps sheet over the current view (PX2). Following it
    never creates a map or replaces the open editor.
  - With the network off, the app looks the same, including its fonts.
  - The content policy blocks an unlisted source, and using the app normally triggers no
    policy error.
  - A custom map background works, also through a proxy. An address on the local network, a
    reply that is not an image and an oversized reply are refused.
  - Links with unusual or dangerous schemes are refused.
- **Readiness & verification:** T01 driver, a local image server and a recorder for "open in
  browser" requests.
- **Deferred to milestone spec:** The outcome for each outside service.

## T15: Google, Billing and Account Emails Return to the App

- **Outcome:** Every flow that needs a web page starts in the desktop app, finishes in the
  browser, and shows its result in the app.
- **Dependencies:** T13, T14.
- **In scope:** Connecting Google and choosing a sheet, both on the web page. Checkout and the
  billing page. Accepting a workspace invite. Links in account emails. Refreshing the app after
  the return, and a Refresh button when the return is lost.
- **Out of scope:** Changes to plans, prices or Google permissions. Preparing these offline
  (S18, S19).
- **Acceptance criteria:**
  - Against stand-ins for Google and the billing provider, each flow completes and the app shows
    the new state without a restart.
  - The return link carries no result and no secret. The app reads the state from the server.
  - Cancelling in the browser leaves the app usable, with a way to try again.
  - A return for another account is refused with a clear message.
  - With no connection, each entry point says why it is unavailable.
- **Readiness & verification:** Local stand-ins for both providers. The real ones are checked in
  U2.
- **Deferred to milestone spec:** The web page for choosing a sheet.

## T16: Offline AI on the Desktop

- **Outcome:** On a capable computer, the assistant answers questions, runs queries and creates
  charts with no connection, using the data on disk. Other computers are told clearly.
- **Dependencies:** T10, S09, S10, S15. S09 runs the core and S15 lets the chart save check the dashboard version. Decisions D4 and PX3.
- **In scope:**
  - **First, a short test** that the engine can read model files from inside the app, without a
    lasting second copy. If not, use the backup in the proposal.
  - The existing offline assistant and its tools running on native DuckDB.
  - Model downloads that check space, resume and are verified.
  - A check of the computer before offering a model. Moving between online and offline chat.
  - Models are the last thing the window kept in browser storage. After this, the window is switched
    to keep nothing when it closes.
- **Out of scope:** New models. New assistant abilities beyond what the web app has offline
  (`AVA-302`). Performance on a 16 GB laptop (`AVA-659`, checked in U2).
- **Acceptance criteria:**
  - On an Apple Silicon Mac with macOS 26 and no network, after a restart, the packaged app
    answers a data question, creates a chart and saves it.
  - The same questions pass on a scripted stand-in model on all targets.
  - An interrupted model download continues where it stopped. A changed file is refused.
  - A computer without the needed graphics support sees an explanation, not a failure.
  - A failed offline answer is never sent to an online model by itself.
  - Reuse one conversation per chat in each mode. A new question, Stop or a
    switch of chat or account leaves no late answer or action in another turn.
    Consent decisions survive restart and apply to follow-ups and titles.
    Reopening a chat offline shows the selected answers in their original
    order, even when the values sent were masked.
  - Offline chat can point to Maps for a known dataset. As on the web, it asks
    to reconnect to discover or insert a saved map. Opening an existing map
    offline is covered by T24.
  - Removing a model frees its disk space.
  - Browser storage is empty after a restart, and no chat, draft, preference or model is lost.
- **Readiness & verification:** The development Mac for the real model. GitHub's Windows computers
  have no suitable graphics card, so real answers on Windows wait for U2.
- **Deferred to milestone spec:** Which computers qualify.

## T24: Maps Without a Connection

- **Outcome:** A map opens offline with its layers, boundaries and styling, on a plain background.
- **Dependencies:** T10, T12, T13, S07, S09, S15. A map save checks the version through S15 (PX3).
- **In scope:** Boundary files on disk. Layer calculations offline. A plain local background with
  label fonts and icons. Editing and exporting maps offline. The rules that hide or shift
  sensitive points.
- **Out of scope:** Downloading street maps for whole regions. Address search, which needs a network.
- **Acceptance criteria:**
  - A map with points, regions, a heat layer and an area calculation opens after an offline restart
    and matches the online result, apart from the background.
  - A missing background never blocks the layers and is explained in the map.
  - A map edited offline is sent after reconnecting.
  - A saved map already embedded in a dashboard renders offline with the same
    access rules. In the Maps list a valid `datasetId` preselects a readable
    dataset in this workspace. Only a person who can manage maps can create
    one, and only by choosing to do so. An invalid or inaccessible selection
    shows the ordinary list.
  - A person who may only see shifted points never gets the exact ones, online or offline.
  - Offline PDF export works.
- **Readiness & verification:** T01 driver with the network off, and a local Supabase.
- **Deferred to milestone spec:** Whether recently seen backgrounds may be kept under each
  provider's terms.

## T36: A Plugin Added Later Runs Without a New Build

- **Outcome:** Two test plugins that did not exist when the app was built are added to it and work,
  one trusted and one sandboxed. This proves the promise that new plugins need no new desktop app.
- **Dependencies:** T10, T13.
- **In scope:**
  - Keeping a plugin's files on disk by digest and serving them from one read-only address inside
    the app, with its own content policy.
  - The two ways to run from the approved [plugin design](../specs/2026-11-06-plugin-ecosystem-design.md#decisions):
    inside the app for plugins from the Avandar team, and in a sandboxed frame with a worker for
    everyone else's.
  - One test plugin of each kind that draws a chart, asks for data and runs a calculation, including
    WebAssembly in the sandboxed one.
  - The two plugins that ship with the app today.
- **Out of scope:** The registry, signatures, the marketplace, the `.ava` installer and the review
  process. They belong to the plugin project. Native code in plugins, which is not supported.
- **Acceptance criteria:**
  - The app's program files are identical before and after adding, updating and removing both plugins.
  - Both plugins run after an offline restart.
  - From inside the sandboxed frame and its worker, every native operation, the app's private
    addresses, its storage and any network address are refused.
  - A changed plugin file is not run.
  - A plugin's SQL is checked and confined like every other query.
  - A plugin that hangs is stopped, and the app stays usable.
- **Readiness & verification:** T01 driver on the development Mac. T33 repeats it on macOS 15 and
  Windows. If the frame fails there, sandboxed plugins stay off on that system.
- **Deferred to milestone spec:** The address format. How the plugin project replaces the test
  loader.

## Part 3: Ready to Release

## T25: Logs, Crashes, Usage Events and Problem Reports

- **Outcome:** When something goes wrong, there is a safe local record of it. Crashes, usage events and
  problem reports reach us when the person is back online, and only if they agreed.
- **Source issues:** `AVA-483`, and the desktop part of `AVA-471`.
- **Dependencies:** T03, T09.
- **In scope:**
  - Local logs with size and age limits. Telling a crash or a hang from a normal exit at the next start.
  - One small queue for usage events, crash records and problem reports.
  - A "Report a problem" dialog in Settings and on every failure screen, with a preview of what is
    sent, the choice to leave parts out, and saving it as a file.
  - Respecting the person's privacy choices.
- **Out of scope:** Outside crash services. Crash dumps. A support inbox. Screen recording.
- **Acceptance criteria:**
  - A forced native crash, a forced window crash, a crashed query helper and a forced hang each leave a
    record that is reported once.
  - Events and reports created offline arrive once, with their original times. After an
    upgrade, queued usage events keep the build ID and app version from capture.
  - With usage tracking declined, no usage event is stored or sent.
  - The preview and the sent report are identical.
  - The dialog works when the database or DuckDB failed to start.
  - Logs stay within their limits after a simulated month.
  - Planted secrets, SQL text and dataset values never appear in any record.
- **Readiness & verification:** A local Supabase with a stand-in destination, and the T01 driver.
- **Deferred to milestone spec:** Limits, and the server route that receives reports.

## T27: Disk Space and Damaged Data

- **Outcome:** People can see and free the space Avandar uses. Damaged local data can be repaired without
  losing work that has not been sent.
- **Dependencies:** S11, S16.
- **In scope:**
  - One screen with the space used by datasets, models, plugins, logs and temporary files, and cleanup
    of what can be fetched again. The rules for datasets come from S16.
  - Limits that follow free space, which covers the desktop part of `AVA-380`. A full disk.
  - Noticing a damaged database, saving unsent work to a readable file, and building a new one from the
    server.
  - Removing everything from this computer.
- **Out of scope:** Automatic deletion of data that exists only on this computer. Upgrades (S11).
- **Acceptance criteria:**
  - The figures shown match the files on disk.
  - Cleanup never offers to delete the only copy of something without a separate, explicit confirmation.
  - A database damaged in several ways is detected, what can be read of the unsent work is saved, gaps are
    named, and the app opens again.
  - Fill the disk during import, sync and a query. In each case the app names
    the interrupted action, explains how to make space and keeps old data
    intact. A fix never deletes the only copy of someone's work.
  - "Remove everything" leaves no Avandar data, models, plugins or saved session behind.
- **Readiness & verification:** Rust tests with damaged files and small test disks, plus the T01 driver.
- **Deferred to milestone spec:** Limits and how often checks run.

## T28: The App Updates Itself, Proven With a Throwaway Key

- **Outcome:** An installed app finds a newer version, checks that it is genuine, installs it when the person
  agrees, and keeps all their data.
- **Source issues:** `AVA-288` (updates).
- **Dependencies:** T09.
- **In scope:**
  - Moving Tauri, its updater (2.14.1 or later) and its command line tool forward together.
  - Checking for updates after startup. Notes and progress. Restarting only when asked, and never during an
    import or with unsaved work.
  - Signed versions, no downgrades, and an address that includes the number of the key.
  - Beta versions of the same app, such as `0.1.0-beta.1`, on their own feed.
  - A test that makes its own key, builds two versions, updates from one to the other, and deletes the key.
- **Out of scope:** The real key (U1). GitHub Releases as the source (T32 rehearses the files, U2 uses the real
  place). A changed local database (S11). A separate trial app.
- **Acceptance criteria:**
  - Version N installs N+1 from a local server, restarts, reports N+1, and still has its session and data.
  - A beta version updates to a later beta and then to the final version with the same data.
  - A changed file, a wrong key, an older version, an old version offered as new, a broken feed and a lost
    connection each leave version N working.
  - Stopping the update at each step, and refusing to start the new version, leaves an app that opens.
  - An app that skipped several versions, including one with a new key, still updates.
  - Being offline shows no error.
  - Rehearsing both versions keeps the checkout clean. Each build reports the commit
    it used.
- **Readiness & verification:** The development Mac, both Mac versions, and a local server. The Windows update is
  first run in T33.
- **Deferred to milestone spec:** Timing, and what forces an update.

## T29: Installers and Signing, Proven With Throwaway Certificates

- **Outcome:** Each system has an installer that installs and removes cleanly and shows no surprise. The whole
  signing process works end to end with certificates that the test creates and deletes, so that the real ones
  only need to be dropped in. The Windows half is written here and proven in T33.
- **Source issues:** `AVA-288` (packaging), `AVA-289` (Windows installer).
- **Dependencies:** T10, T14, T28.
- **In scope:**
  - One Mac disk image for both kinds of Mac. Measure its size. Above 250 MB, make one per kind.
  - Two forms of the Windows installer: the normal one, and one for the Microsoft Store that is silent and
    downloads nothing. The Store takes the second (D12).
  - Icons, names, version details and third-party licence notices. Require the
    corrected T34-O2 wording and label before generating notices. Use only
    verified corrected copies for rehearsals until the source fix lands.
    Include the GEOS source and the material to relink each shipped helper.
  - Signing every program file, and Apple's hardened mode with no exception on the main app.
  - Everything Apple's and Microsoft's services are known to require that can be checked locally.
  - Upgrading, reinstalling and removing, and what happens to data each time.
- **Out of scope:** Real certificates, Apple's notarization service, and Microsoft's reputation and Store
  checks (U1, U2).
- **Acceptance criteria:**
  - Install, open, sign in, query a file, draw a map, update, and uninstall. No keychain question, firewall
    question, permission question or administrator password appears at any point.
  - The app opens no network port.
  - Every program file inside the package carries the test signature, and strict verification passes.
  - The hardened Mac app can import, query, use maps, reach the Keychain and run offline AI, once T16 has
    landed.
  - An update signed with the same test certificate still reads the saved session without a prompt.
  - Uninstalling keeps local work and says so.
  - Check the source commit from the repository root before packaging. A release
    requires a clean checkout and a matching build ID.
  - Check the full notice inventory and the pinned GEOS source archive. Relink each
    Mac helper with a marked GEOS and verify the marker and offline map calculations.
- **Readiness & verification:** The development Mac for both Mac versions, in a keychain made for the test. The
  Windows installers are first built, signed and run in T33.
- **Deferred to milestone spec:** The installer's options.

## T31: Every Feature Checked in the Real App

- **Outcome:** A written, tested list shows that each Avandar feature works on the desktop, or says
  plainly why it does not. It is proven on a Mac first. T33 repeats it on the other targets.
- **Source issues:** `AVA-289` (part).
- **Dependencies:** T16, T24, T27, T29, T36, S23. With these, every earlier T and S milestone is done.
- **In scope:**
  - The feature list from the
    [product coverage table](../specs/2026-08-11-tauri-desktop-migration-design.md#product-coverage), turned into
    tests or written reasons.
  - For each feature: online, offline, after an offline restart, and after reconnecting, in the packaged app.
  - The list of things a person should notice from the
    [proposal](../specs/2026-08-11-tauri-desktop-migration-design.md#what-a-person-should-notice).
  - The [saved-map chat](../../tests/e2e/dashboard-chat-saved-map.spec.ts) and
    [Maps link](../../tests/e2e/dashboard-chat-maps-handoff.spec.ts) flows in
    the packaged app, including the Spanish request, preview, confirmation and
    translated unavailable, offline and retry messages.
  - Clarification answers before and after restart, including multiple choices,
    a typed answer with line breaks and the translated “None of the above”.
    Check what the person sees and what each request contains.
  - Accessibility, right-to-left layout, every supported language, small windows and high-resolution screens.
  - The new user guide (PX6), including highlight placement, offline progress,
    publishing on reconnect and a dismissal on the web.
  - Speed and memory targets compared with the web app, and app size.
  - A simulated working day with sleep, network changes and sync. It extends the script from S23.
  - Fixing issues found by the feature checks. Larger issues from those checks get their own milestone before T32.
- **Out of scope:** New features. Real outside providers.
- **Acceptance criteria:**
  - Each line in the list links to a passing test, or to a written reason. The owner reviews the reasons in U2.
  - A new route, table, function or export without a line fails a check.
  - No desktop text is missing a translation, and no serious accessibility problem remains.
  - Startup, first dashboard, a large query and memory use meet the written targets.
  - The long session ends with the server and the desktop in agreement.
  - Check crosswalk visibility, mapping exports and edits before and after access
    changes. Check translated dashboard block confirmations, including list plurals,
    chart names and an unsaved map.
- **Readiness & verification:** All earlier test tools, a local Supabase and the development Mac, with both Mac
  versions. Desktop checks run locally.
- **Deferred to milestone spec:** The targets and how the list is kept current.

## T32: Release Rehearsal on a Mac and Handover

- **Outcome:** One set of commands turns a version number into complete Mac release files, with throwaway keys. The
  release workflow is written around the same commands. The owner has one short, exact guide for the final stage.
- **Source issues:** `AVA-288` (release process).
- **Dependencies:** T31.
- **In scope:**
  - The release commands, and the release workflow that calls them, with every signing, notarization and Store step
    written and waiting for its secret. Both refuse to publish if one is missing.
  - A complete local rehearsal for both kinds of Mac with throwaway signatures. Nothing is published.
  - Version numbers, release notes and the update feed. Keep version overrides and
    the local test feed outside tracked files during rehearsal.
  - A rehearsal of an update that also changes the local database, using the test from S11.
  - Guides for a release, a bad release, a lost key and an expiring certificate.
  - The step-by-step guide for U1 to U3, with the exact production settings for browser sign-in, tested on local
    Supabase. Give the owner the exact steps to hold and promote the web release
    on staging and production. Include a results sheet and an illustrated install page.
  - Moving the old Electrobun specs and the finished offline design to the archive and updating links to them.
- **Out of scope:** Running the desktop workflow on GitHub (T33). Real secrets,
  public releases and production settings. The Data Pages follow-up starts after T32.
- **Acceptance criteria:**
  - The rehearsal produces installers, update files, signatures and a valid feed for both kinds of Mac.
  - Removing any one secret stops the release commands before they publish, with a message that names it.
  - An app updates from rehearsal version N to N+1 using exactly those files, with a changed local database and unsent
    work, and loses nothing.
  - Following the owner's guide with stand-in values reveals no missing step.
  - The manifest and web bundle identify the same clean commit. Reject untracked
    changes or a conflicting supplied commit before packaging.
- **Readiness & verification:** Both Mac builds run locally. The release workflow stays idle.
- **Deferred to milestone spec:** The workflow layout and the version scheme.

## T33: Windows and Intel Proven: CI Is Turned On

- **Outcome:** Every desktop check runs on GitHub and passes on an Apple Silicon Mac, a real Intel Mac and Windows
  x64. This is the first time that the app runs on Windows and on a real Intel Mac.
- **Source issues:** `AVA-289` (the part that proves Windows).
- **Dependencies:** T32, delivery of the Data Pages follow-up and the affected T31 and T32 checks.
- **In scope:**
  - Start the workflow on pushes to `feat/tauri` and `*/native-ci-*` (PX4).
    Use `feat/native-ci-tauri` for T33 and that pattern for later desktop fixes.
    Check out the exact pushed commit and use the same commands as the local
    checks. Use standard GitHub-hosted runners, read-only repository permissions
    and no release or service secrets. Follow the usual
    [milestone pull request rules](#how-the-branch-works).
  - The DuckDB build from T34 for Windows, and the confined helper there.
    Verify the runtime library in every archive, compare offline results with
    the reference and repeat T29’s relinking check on Windows.
  - Before U2, verify that the web jobs running the comment sync test have
    Rust for its automatic host build, or run those specs in a separate job
    with Rust. Check a clean run with no prebuilt binary.
  - Every automated test, the T31 feature list, the update test and the installer and signing tests on each target.
  - The release rehearsal from T32 on all targets, through the release workflow. Its files stay with the GitHub run
    and are never published as a release. The repository is public, so anyone signed in to GitHub can download them for
    as long as GitHub keeps them.
  - Every line in [Checks that wait](#checks-that-wait) that GitHub can run.
  - A checklist of every earlier criterion that names all targets or both systems, rechecked on each one.
  - Fixing what this finds. Windows needs the most care: confinement, the credential store, file names and locks,
    the web view, links that open the app, the title bar, the sandboxed plugin frame, and the installer.
- **Out of scope:** Real certificates and publishing. A pull request to `develop`. Larger issues
  from the platform checks get their own milestones before the [final fixes](#outstanding-changes).
- **Acceptance criteria:**
  - All checks pass on all three targets, on one commit, twice in a row.
    Each pass runs every native job. Rerunning only failed jobs cannot count.
  - Every line of the checklist has a result for each target.
  - On Windows: install, sign in through the browser, import a file, query it, draw a map, reopen offline, sync,
    update and uninstall. The attacks on the helper from T05 and on the frame from T36 all fail.
  - The same flow passes on macOS 15, on both kinds of Mac.
  - The app installs, tests and packages on computers that never had Bun.
  - A deliberate type error, Rust warning, or test driver in a release build each fails the run.
  - The rehearsal produces installers, update files, signatures and a valid feed for all targets, and removing any
    one secret stops the workflow before it publishes.
  - The first push of a branch always runs in full. Later pushes that change only
    documents skip the native jobs. A skip never counts as a pass. If the last
    commit differs only in documents, name both commits and show the difference.
    Otherwise check the new commit twice.
  - The push publishes no package or release and changes nothing on staging or production.
  - Two clean checkouts resolve the same driver dependencies. A timed-out Windows run
    leaves no child processes or temporary profile.
- **Readiness & verification:** GitHub's Mac and Windows computers, without release secrets.
- **Deferred to milestone spec:** Caching, time limits, which changes start the full run, whether a push also starts a
  web preview, and how tests on GitHub reach a Supabase stack. The local one needs Docker, which GitHub's Mac and
  Windows computers may not offer.

## Final follow-up milestone

After T33 and any larger platform fixes, complete the [outstanding changes](#outstanding-changes)
before U1. Give each item its own slice, pull request and verification record.
Add later items here as they arise. The owner approves each merge separately.

| Slice | Source | Finish when |
| --- | --- | --- |
| T01-F1 | [#406](https://github.com/AvandarLabs/avandar/pull/406) | The driver’s local reporting tests cover paths with spaces, adjacent credentials and SQL, and readable repository paths |
| T34-O1 | [#408](https://github.com/AvandarLabs/avandar/pull/408) | The kit verifier gives the same useful, path-free diagnostics for relative and absolute inputs. Relinking reports retain their provenance |
| T34-O2 | [#408](https://github.com/AvandarLabs/avandar/pull/408) | The Lucent notice matches the pinned source and the libtiff licence label matches the included text. Rebuild both Mac kits, compare their archives and recheck installer notices from the corrected sources |
| T34-O3 | [#408](https://github.com/AvandarLabs/avandar/pull/408) | After T34-O2, the build guide matches the generated notice inventory, files and cleanup order. A test checks the guide |

Repeat the affected T33 checks on the integrated result.

## Part 4: The Final Stage, Which Needs the Owner

**Stop before U1.** The owner takes over after the
[final follow-up milestone](#final-follow-up-milestone). The guide from T32
has the exact clicks and commands for U1 through U3.

## U1: Needs the Owner: Accounts, Certificates and Secrets

- **Outcome:** Every account, certificate and key exists, is backed up, and is stored where only the release
  workflow can use it.
- **Source issues:** `AVA-288`.
- **Dependencies:** The final follow-up milestone. Decision D12.
- **In scope:** This list, in this order, because the first three can take days.

| # | What the owner gets or does | Notes |
| --- | --- | --- |
| 1 | An Apple Developer Program membership | 99 USD a year. A company needs a [D-U-N-S number](https://developer.apple.com/support/D-U-N-S/), which is free and can take about five business days. The legal name is what people see on the Mac |
| 2 | A Microsoft Store developer account | The Store is the main way to get the Windows app (D12). Open a [Store developer account](https://developer.microsoft.com/en-us/microsoft-store/register/) |
| 3 | A Windows signing service and its identity check | Needed in both cases. [Microsoft's options](https://learn.microsoft.com/windows/apps/package-and-deploy/code-signing-options): its own Artifact Signing service, or a certificate from another company. Recommended: Artifact Signing. It is open to organizations in the USA, Canada, the EU and the UK, and to individuals in the USA and Canada. The more expensive EV certificates no longer avoid the warning. Check the price and rules on that day |
| 4 | A "Developer ID Application" certificate from Apple, exported with a password | Only the account holder can create it |
| 5 | An App Store Connect API key for notarization | The key file, key ID and issuer ID. The file can be downloaded once |
| 6 | The real update key and its password | Made on the owner's computer with one command, no account needed. **Losing it means that installed apps can never update.** Keep two backups in different places |
| 7 | A protected GitHub environment named `desktop-release` | The owner is the required approver. Only version tags may use it |
| 8 | The secrets below, added to that environment | None is ever pasted into a chat, a file in the repository or a pull request |

| Secret | From |
| --- | --- |
| `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY` | Item 4 |
| `KEYCHAIN_PASSWORD` | Any new random value, used only during the build |
| `APPLE_API_ISSUER`, `APPLE_API_KEY`, `APPLE_API_PRIVATE_KEY` | Item 5 |
| `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Item 6 |
| The Windows signing values | Item 3. The names depend on the provider |

- **Out of scope:** Publishing anything.
- **Acceptance criteria:**
  - The release workflow's secret check passes.
  - A signed build that is not released finishes for all targets. Apple accepts the app, with DuckDB and its map
    calculations, and the disk image. Both systems report the right publisher.
  - The update key was restored once from a backup and still works.
- **Readiness & verification:** The owner completes the list and checks the workflow results.
- **Deferred to milestone spec:** Nothing. The T32 guide covers it.

## U2: Needs the Owner: Merge, Production Settings and Tests on Clean Computers

- **Outcome:** A signed test version works on computers that have never seen Avandar, against the real services.
- **Source issues:** `AVA-288`, `AVA-289`, `AVA-791`, `AVA-659`.
- **Dependencies:** U1.
- **In scope, first the merge and the production settings:**

| # | Step, done by the owner |
| --- | --- |
| 1 | After one final sync, [a settled migration order](#facts-that-shape-the-plan) and then passing desktop and web checks, **the owner approves the pull request from `feat/tauri` into `develop`**, arranges to hold the new staging web pages and **merges the pull request**. The merge starts the staging release at once |
| 2 | On staging, wait for the database migration, including `usage_analytics_events.build_id`, to finish before promoting the new web pages. Confirm the hosted build succeeds and reports the released commit. Check saves, conflicts and versioned dataset files |
| 3 | Release `develop` to production with the same hold. Finish the database migration, deploy the server functions and verify the hosted build before promoting the web pages. Check the released commit on the live site |
| 4 | Supabase Auth: turn on the OAuth server, set the address of the sign-in page, and register the desktop app with its one exact return address. Captcha stays on |
| 5 | Google Cloud and the billing provider: add the return addresses T15 lists, if any |
| 6 | Web app settings: add any new values the guide lists |

- **Then the tests,** on an Apple Silicon Mac, an Intel Mac and a Windows 11 x64 PC. Each is new or freshly reset, with no developer tools. One of them has 16 GB of memory:

| # | Check on each computer |
| --- | --- |
| 1 | Download in a browser and install, with the network off for the first opening. Drag the title bar with a real pointer. On Windows also install from the Store. Write down every warning the system shows |
| 2 | Sign in through the browser with a real account and the real captcha |
| 3 | Import a file, open a Data Page and a map, export a PDF |
| 4 | Connect a real Google account and choose a sheet |
| 5 | Start and cancel a checkout, and open the billing page |
| 6 | Turn the network off, restart, make changes, reconnect, and see them on the web |
| 7 | Use offline AI and judge its speed (`AVA-659`) |
| 8 | Update from the first beta version to the second, from GitHub Releases. Still signed in with no new prompt, data intact |
| 9 | Uninstall and check what remains |

- **Also in this stage:** Every line in [Checks that wait](#checks-that-wait) that names U2.
- **Out of scope:** New features. After a fix, the owner repeats the affected checks on a new beta version.
- **Acceptance criteria:**
  - Nothing reached `develop`, staging or production before the approval in step 1.
  - On staging and production, the first consented web usage event after release has
    a `build_id` equal to the commit released there.
  - Every line passes on every computer, or has a fix or an accepted reason in the results sheet.
  - The Mac opens the app without a security block.
  - Windows shows the right publisher. An app from the Store shows no warning. For a direct download a SmartScreen warning is acceptable at first.
- **Readiness & verification:** Three computers, a real Avandar account, a Google account, and beta versions marked as pre-releases. **Pre-releases on GitHub are visible to everyone.**
- **Deferred to milestone spec:** Nothing. The T32 guide covers it.

## U3: Needs the Owner: Launch

- **Outcome:** The first version for real users is public.
- **Source issues:** `AVA-288`.
- **Dependencies:** U2.
- **In scope:**

| # | Step | Who |
| --- | --- | --- |
| 1 | Say "go" and confirm the version, 0.1.0 | Owner |
| 2 | Read the privacy notice and terms for local data, logs, crash records and problem reports, and update them if needed | Owner |
| 3 | Tag the version and approve the protected release | Owner |
| 4 | Submit the Windows app to the Store and wait for its review | Owner |
| 5 | Install the public version on one Mac and one Windows PC as a last check | Owner |
| 6 | Publish the download page and announce it | Owner |
| 7 | Release 0.1.1, even if small, to prove that the first public version can update | Owner |

- **Out of scope:** Paid promotion. Freezing the local database: S11 makes that unnecessary, because the app rebuilds
  the synced tables when the schema changes and keeps unsent work.
- **Acceptance criteria:**
  - The public version installs and updates to 0.1.1 with data intact, also from a beta version.
  - A Postgres migration merged after the launch reaches an installed app without losing data and without a
    hand-written local change.
  - This roadmap and the desktop proposal move to the archive.
- **Readiness & verification:** The upgrade tests from S11 run in CI.
- **Deferred to milestone spec:** Nothing. The T32 guide covers it.

## What Stays Unproven, and Until When

**Nobody opens the app on Windows until T33,** because the development Mac cannot run it and desktop builds on GitHub
start in T33. This is the largest schedule risk in the roadmap. Expect T33 to find real work. The compile-only
check from T01 finds missing or wrong code early. It says nothing about behavior.

**An optional way to lower this risk:** a virtual machine with Windows 11 for Arm on the development Mac. It runs x64
apps through emulation, needs no certificate and would show the first Windows problems much earlier. The owner
would have to install and license it, so no milestone depends on it.

| Unproven | Until | What lowers the risk earlier |
| --- | --- | --- |
| The app on Windows, in any form | T33 | The compile-only check. Each milestone lists its Windows code |
| The confined helper on Windows | T33 | The same tests as on the Mac. The backup is the browser engine on Windows only |
| A real Intel Mac, and macOS 15 | T33 | The Intel app runs through Rosetta when native code changes |
| Apple accepts the app | U1 | T34 and T29 sign everything, use hardened mode and run strict checks |
| No security block on a stranger's Mac | U2 | T29 |
| What Windows and the Store show | U2 | T33 signs with a test certificate. T29 builds the Store form |
| The saved session survives a real signed update | U2 | T29 tests it with one test certificate |
| Updates from GitHub Releases | U2 | T28 and T32 use the same files from a test place |
| Sign-in with the real captcha | U2 | T14 uses Cloudflare's test keys, which accept any address |
| Real Google and billing flows | U2 | T15 uses stand-ins |
| Offline AI on Windows, and on a 16 GB laptop | U2 | T16 tests the real model on a macOS 26 Mac, or lists it in [Checks that wait](#checks-that-wait) |

If Apple's check fails in U1, the likely cause is the map extension. Decision D10 has the backup.

## Linear Coverage

| Issue | Where it lands |
| --- | --- |
| `AVA-285` | T08 and T09. It closes with T09 |
| `AVA-286`, `AVA-287` | T02 |
| `AVA-288` | T28, T29 and T32 without certificates. U1 to U3 with them |
| `AVA-289` | T29, T33 and T31. U2 on a real PC |
| `AVA-290`, `AVA-295` | S05 |
| `AVA-291` | S05, S12 and S15 for rows, S16 for files |
| `AVA-292` | S04 |
| `AVA-293` | S06. Decision D6 changes how a conflict is detected |
| `AVA-294` | S08 |
| `AVA-367` | S01 and S03 for the local database, S11 for later changes. "One migration per Postgres migration" is no longer needed |
| `AVA-368` | T05 and T07 |
| `AVA-369` | T06 |
| `AVA-370` | T35 and T05 |
| `AVA-468` | T03 |
| `AVA-483` | T25 |
| `AVA-770` | S04 |
| `AVA-791` | T14. U2 with the real captcha |

Related issues that are not part of this roadmap's own scope:

| Issue | Treatment |
| --- | --- |
| `AVA-471` (queue usage events offline) | T25 does the desktop part. The web part stays separate |
| `AVA-380` (limits that follow free disk space) | T27 does the desktop part. The web part stays separate |
| `AVA-302` (more offline assistant abilities) | Later. T16 brings the desktop level with the web app, and new abilities then arrive on both |
| `AVA-659` (offline AI on a 16 GB laptop) | U2, because it needs a real laptop |
| `AVA-987` (a smarter merge), `AVA-988` (an assistant made for the desktop), `AVA-989` (limits per workspace and person) | Later work named in D6, D4 and O1 |

## Deferred on Purpose

| Item | Reason |
| --- | --- |
| The plugin marketplace, and opening `.ava` files by double-click | They belong to the plugin project. T36 proves that they will not need a new desktop build |
| Shapefile import on the desktop | It has its own spec and should be built once for both |
| Storing street-map backgrounds for whole regions | Depends on each provider's terms and is a feature of its own |
| Smaller update downloads | The full download works. Add it if size becomes a complaint |
| Installing for all users of a PC, and mass rollout tools | Wait for a customer who needs it |
| Intel Mac checks after GitHub retires those runners in fall 2027 | Decide in 2027 from usage figures |
