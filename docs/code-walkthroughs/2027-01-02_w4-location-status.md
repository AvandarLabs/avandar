# Location status on the dataset page and in chart publication

<small>Prepared January 2, 2027</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>113</td><td>Insertions (+)</td><td>11,635</td></tr>
> <tr><td>Added</td><td>66</td><td>Deletions (-)</td><td>342</td></tr>
> <tr><td>Deleted</td><td>0</td><td>Net change</td><td>+11,293</td></tr>
> </table>

</small>

## 1. Purpose

A person opening a dataset after finding locations from its addresses needs to know which addresses received an answer and whether a source refresh brought in any new ones. For example, when a refreshed dataset adds a new address, the person should be able to review the proposed lookup from the dataset page. Previously, publishing a dashboard with two charts over the same dataset could fail when reading the second chart triggered a fresh location read. The first chart’s source check could fail even when that reread returned unchanged location results.

This change:

- Shows the dataset's location results and saved settings on its **Metadata** tab (§4).
- Offers to find locations for distinct addresses that still have no saved answer<sup> G6</sup> (§5).
- Refreshes the dataset once it confirms the result of a run started from either dataset entry point (§6).
- Lets a chart-only dashboard publish continue when a repeat read confirms the same locations (§7).

## 2. Background technical context

```text
supabase/schemas/
├── 21.datasets__geocoding_bindings.sql
└── 17.datasets__geocoded_addresses.sql
src/clients/
├── qetl/QueryMediator/
│   ├── CatalogReads/LocationSnapshots/       (changed)
│   └── datasetLocations/collectAddressChains/ (changed)
└── dashboards/DashboardClient/
src/hooks/datasets/
└── useMissingLocationCount/                  (new)
src/views/DataManagerApp/
├── DatasetMetaView/                          (changed)
│   └── DatasetLocationsSection/              (new)
└── FindLocationsModal/                       (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `21.datasets__geocoding_bindings.sql` | Stores a dataset's location settings<sup> G4</sup>, including its address columns and country. |
| `17.datasets__geocoded_addresses.sql` | Stores one found or not-found answer per distinct address in a dataset. |
| `LocationSnapshots` | The query engine's verified reads of location settings<sup> G4</sup> and found answers. Dataset views and chart queries share these reads. |
| `collectAddressChains` | Reads distinct addresses from a stored dataset and counts those without a saved answer<sup> G6</sup>. The Find locations flow also uses it to prepare lookups. |
| `DashboardClient` | Publishes dashboard snapshots, including chart data read through the query engine. |
| `useMissingLocationCount` | Counts unanswered addresses for the dataset page using the query engine's address collector. |
| `DatasetMetaView` | The dataset page, including its Metadata tab and actions menu. |
| `DatasetLocationsSection` | The Metadata tab's location summary and entry point for finding new locations. |
| `FindLocationsModal` | The flow where a person checks address settings, agrees, previews and starts a lookup. |

</small>

<div style="page-break-before: always"></div>

## 3. Shape of the solution

The Metadata tab and the query engine read the same saved location settings<sup> G4</sup> and results. The section presents that data and counts unanswered addresses locally. The run watcher refreshes those reads when an accepted run ends. For chart-only publication, the dashboard checks the verified location versions before uploading the charts’ dataset snapshots.

```text
Saved location settings and address results
  |--> Verified location reads + current column list --> Locations on Metadata
  |     `--> Local count of unanswered addresses --> Check and agree
  |                                                     v
  |            Dataset refresh <-- Watched run ends <-- Person starts lookup
  `--> Located dataset and saved-query reads
          `--> Check each chart's location sources --> Upload dataset snapshots
```

> *The status section, local count and chart snapshots all rely on the location data the query engine verifies for the dataset.*

## 4. The dataset page shows verified location results and settings

The Metadata tab places **Locations** between **Columns** and **Data preview** for a stored dataset. Once it can verify the saved settings and outcomes, it shows a summary. A virtual dataset omits the section because it cannot have location settings<sup> G4</sup> of its own. `DatasetMetadataTabPanel` mounts the section, which starts fresh when the signed-in person, workspace or dataset changes.

### 4.1 The summary counts saved answers and shows current column names

The summary uses the same match classification as the dataset's location-match column. It groups distinct stored outcomes by match quality<sup> G5</sup>, including **Placed by hand** and **Not found**. A stored **Not found** counts as an answer. A stored result without a match classification still contributes to the total in the heading. An address that source rows no longer contain can still be in the stored total, because the total reads saved outcomes<sup> G6</sup>.

The summary uses the existing database fields for saved location settings<sup> G4</sup> and results. `createDatasetLocationsSummary` matches configured input columns by ID and shows their current display labels in the saved order. Renaming a column updates both the column list and the Locations summary. The new-address count still reads the column by its stored header, so a display-name change does not change which addresses it counts. Country appears in the reader's language. **Set up** shows the setup date and the member's name when a member read for this session can supply it.

### 4.2 The page shows the state of its reads before offering actions

`useDatasetLocationsData` uses the same `CatalogReads` entries as chart queries and checks the current column list through `useCurrentLocationColumns`. The workspace member lookup for setup attribution also uses the current sign-in session. The section accepts saved outcomes<sup> G6</sup> only for the displayed dataset, workspace and settings revision. After reconnecting or an access change, the page uses saved outcomes only after it has verified the dataset’s location settings<sup> G4</sup> again. A normal reread can retain a still-verified summary. Invalidation or access loss withdraws the summary. A late reply from retired access cannot restore it.

```text
[Evaluate location reads] after a read, retry or access change
  |-- No setup, access refused or first settings unread offline --> [Hidden section]
  |-- Reading required data for known setup or retrying settings --> [Locations loading]
  |-- Required read fails or pauses and can be reported --> [Locations unavailable]
  |-- Input verified missing and outcomes unavailable --> [Missing-column repair]
  `-- Settings, columns and outcomes verified --> [Locations summary ready]

[Locations unavailable] -- Try again --> [Evaluate location reads]
[Locations summary ready] -- Verification withdrawn --> [Evaluate location reads]
```

> *A verified missing input can leave the summary visible. The warning still offers eligible editors a way to change settings, and the new-address prompt is withheld.*

When the column list is already known to be outdated, the section verifies it again before declaring a column missing. A normal expiry reread can keep a usable complete column list on screen. A new settings revision can force one reread of found locations that were dropped when the settings changed.

## 5. The page counts distinct addresses with no saved answer

The summary describes saved outcomes<sup> G6</sup>. The new-address prompt answers a different question about the rows in the currently loaded dataset. The page uses the query engine's existing address collector on the device. The count cache keeps the number and, when available, the found-data version<sup> G3</sup> used in the calculation. The cache key includes the workspace, dataset, dataset access token<sup> G2</sup>, settings revision, ordered stored column headers and a version for the last verified settings read. The count stays in memory, and the cache holds no list of addresses.

### 5.1 The collector counts unanswered addresses without returning address chains

For an example with five source rows, suppose two repeat address A, one contains address B, one contains address C, and one is blank. A has an exact match, B has **Not found**, and C has no result. The summary counts two saved answers<sup> G6</sup>, A and B. The collector finds three distinct addresses and offers one new lookup, C.

#### Step 1. `useLocationCount`

`useMissingLocationCount` calls `useLocationCount` for the number and loading status. The Locations section calls `useLocationCount` directly to also receive the failure state and a retry action. The count waits for verified settings, current dataset access, and a column list that includes the configured address inputs and the latitude, longitude and match outputs. It passes the stored address column headers in the configured order to `WorkspaceQuerySession.collectAddressChains`. A column displayed with a new name keeps the same stored header, so the count does not change for that rename.

#### Step 2. `collectAddressChains`

The collector reads distinct nonblank addresses and removes any whose address key matches a stored outcome. It computes totals before applying the limit. The hook requests `onlyMissing: true` and `limit: 0`, so the example returns one missing address and zero address chains<sup> G1</sup>. No address is sent for a lookup in this count.

**File: `src/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/collectAddressChains.ts`**

```typescript {7,13}
async function _runLeasedCollection(
  context: LeasedCollectionContext,
): Promise<CollectAddressChainsResult> {
  ...
  const totals = buildCollectAddressChainsResult({
    distinctAddresses,
    foundLocations: foundSnapshot.rows,
    countryName,
    onlyMissing: validatedOptions.onlyMissing,
    limit: validatedOptions.limit,
  });
  // Releasing the lease is slow enough for a newer read to arrive.
  return { ...totals, foundEpoch: foundSnapshot.foundProof?.foundEpoch };
}
```

#### Step 3. `useLocationCount` checks the returned version

The query engine takes the found-location version from the proof for the data it actually read. If the count used version 12 and version 13 arrives before the count is shown, the hook hides the count and rereads. If the collector itself used version 13, a matching observation of version 13 needs no second count. A version captured after the database resource was released could incorrectly describe the older count as current.

### 5.2 Refresh withdraws old counts before computing a replacement

When source rows refresh, `invalidateDatasetRowQueries` cancels pending location counts before invalidating the dataset-page queries.

```text
[Waiting for settings, columns and access] -- Verified --> [Counting addresses]
[Counting addresses] -- Result still current --> [Current count]
                     |-- Found data changed during count --> [Count withheld]
                     `-- Count fails with current inputs --> [Count failed]
[Current count] -- Rows, verified settings or found data change --> [Count withheld]
[Count withheld] -- Current inputs ready --> [Counting addresses]
[Count failed] -- Try again --> [Counting addresses]
```

> *The section can keep a verified summary while it waits for a current count.*

A count that fails because its read was superseded can retry up to three times. A count failure the section can report shows **The addresses could not be counted** with **Try again**. When the hook has no current count, it supplies zero and the section suppresses the offer.

Selecting **Find 1 new location** or **Find N new locations** opens **Check and agree** when the saved configuration is usable. Opening that page sends no address for lookup. The person still chooses whether to agree and preview, then whether to start a run.

## 6. Both Find locations entry points share one dataset refresh

The dataset actions menu and the Locations section use `useOpenFindLocations` to load the window on demand. The dataset header follows the run after it accepts the start report from either entry point. The offer to find new locations stays hidden while the page follows that run.

### 6.1 A lookup start keeps the session and dataset access of the window where the person agreed

When a person starts the lookup after agreeing, `useStartLocationsRun` captures the callback and the session and dataset access associated with that opening of the Find locations window, before it checks columns or awaits the start response. The callback keeps the run ID first. Its optional second argument carries the opening’s workspace, dataset, dataset access token<sup> G2</sup> and a ticket that identifies the session, all in memory. `useStartedLocationsRun` checks that the reported dataset and workspace match the page and that the reported session ticket and dataset access are still live. When a caller supplies only the run ID, the hook validates the access from the page render that created the callback and checks the render’s session when it was already available.

Separately, the modal accepts close requests only from its newest opening.

### 6.2 A terminal result refreshes the dataset before the offer can return

The dataset header mounts one `FindLocationsRunWatcher` for the newest run `useStartedLocationsRun` registers in the tab's `StartedLocationsRunStore`.

```text
[Waiting for session and access] -- Both ready --> [Opening ready]
[Opening ready] -- Sign-in, connection or access ends --> [Opening ended]
[Opening ended] -- Start over --> [Waiting for session and access]
[Opening ended] -- Late reply from that retired opening --> [Start ignored]

[Opening ready] -- Person starts and response passes live access checks -->
  [Dataset follows run] -- Confirmed success, failure or cancellation -->
  [Refreshing dataset] -- Refresh succeeds and same run is still followed -->
  [Run cleared from the dataset page]
[Refreshing dataset] -- Refresh fails --> [Dataset still follows run]
[Dataset follows run] -- Session or dataset access retires --> [Watch ends]
```

> *A late reply still reports the opening that sent it. After Start over, only an accepted start from the new opening can register its run for refresh.*

An unknown or unreadable run provides no terminal result. Leaving and returning to the dataset page resumes the watch while the tab, session and dataset access remain live. The store clears a run after refresh only when its ID, session and dataset access still match, so an older refresh cannot clear a newer run. A failed refresh can leave the new-address offer hidden until a refresh succeeds.

## 7. A chart publication can finish across an unchanged location read

The location reads that support the Metadata tab also feed chart queries. A chart can read the located dataset directly. In the two-chart case, the second chart reaches the same dataset through two nested saved queries. Both snapshots need to agree with the location data still verified when their publication checks them before uploading.

### 7.1 An unchanged location reread keeps the version used by earlier charts

`stageLocationSnapshotPublication` keeps the found-data version<sup> G3</sup> when its request still holds the query’s current valid proof for the same settings revision and `areFoundRowsEqual` confirms that both lists have the same length, row order and field values. For example, suppose the first chart used a row at latitude 40 and the second chart causes a reread after expiry. If the same result still has latitude 40 and all other fields and rows agree, the fetch time can advance while the found-data version stays the same.

```text
[First chart records a verified location version]
  |
  v
[Read the remaining chart datasets]
  |-- Equal reread after expiry or refetch --> [Version stays current]
  |     Same settings revision and all ordered rows and fields match.
  |-- Changed ordered rows or settings --> [Earlier proof ends]
  `-- Explicit invalidation --> [Earlier proof ends even if later rows are equal]

[All dataset snapshots built] --> [Check location sources and publication access]
  |-- Every source version and access still current --> [Upload dataset snapshots]
  `-- Any check fails --> [Stop before dataset upload]
```

> *One superseded location source can stop the whole publication, even if the chart reads it through saved queries.*

A coordinate moving from 40 to 41, a row added or removed, and a change to any stored field each end the earlier proof.

An older reply cannot restore the version used by earlier charts after its proof has been replaced or invalidated.

### 7.2 The publisher checks all datasets’ location sources before the first dataset upload

`_uploadDashboardSnapshots` builds each dataset snapshot and collects the location source checks reported by the query engine. After all reads finish, it runs those checks and verifies publication access before starting the dataset uploads. The two-chart cases cover first publish and republish with both limited and unlimited dataset snapshots. When a location source check rejects the new revision, the publisher aborts it before any dataset upload and keeps the prior snapshot revision on republish.

## 8. Interface changes

```text
Dataset page / Metadata
  Columns
  Locations                          2 addresses   [Change settings]
    Match quality                    Address 1  |  Not found 1
    Address columns                  Street, City
    Country                          Spain
    Set up                           October 12, 2026

    1 address is not located yet     [Find 1 new location]

  Data preview

  Change settings                    --> Address
  Find 1 new location                --> Check and agree
  Dataset actions menu
    Find locations from addresses    --> Address

  Find locations from addresses
    Address   |   Check and agree   |   Preview   |   Start
    When an opening ends: Find locations stopped       [Start over]

  [Label] is a button. The arrows show where each action opens the window.
```

> *The Locations section and dataset actions menu open the Find locations window at different steps.*

Browser captures were unavailable because browser access was outside the verification scope.

| Dataset or read state | What a person sees under Locations |
| --- | --- |
| Configured, with no saved outcomes<sup> G6</sup> in the match groups | **No locations found yet.** The verified settings still appear. Any saved result without a match classification still contributes to the heading total. |
| Reading required data for a known setup or retrying a reported settings failure | **Locations** and a loading indicator. |
| A required read is unavailable | **The locations of this dataset could not be read** and **Try again**. |
| A configured input column is gone | A warning names the number of missing address columns. Editors can select **Change settings** in the warning. Any verified summary remains visible, and the new-address prompt is hidden. |
| The unanswered-address count fails | The verified summary remains visible with **The addresses could not be counted** and its own **Try again**. |
| An editor is offline | Verified facts remain visible. The settings and new-location buttons are disabled when present, with **Finding locations needs an internet connection.** |
| A viewer has read-only access or uses the desktop app | The section shows the summary and any available unanswered-address count. The settings and lookup buttons are absent. |
| The dataset page is following a run | The section withholds the new-address prompt until the run’s confirmed result has refreshed the dataset. |

If loading the window fails, either entry can show **Find locations could not open** and suggest checking the connection and trying again.

The section restores focus to the connected trigger when focus is still on the section. If the user has moved focus, it stays where they put it.

## 9. Decisions

- **The dataset page and the query engine share the verified location reads<sup> G7</sup>.** A separate page cache could show different results from a chart after the same refresh. A separate cache would need to preserve the same access and invalidation guarantees before it could replace the shared reads.
- **A start response carries the access of the window that agreed to the run.** Reading the current window's access when the reply arrives would let an earlier reply act on a later opening. A different source of identity would need to prove the same link to the initiating opening.
- **An equal reread preserves the location version that chart queries already used.** Treating every completed request as a change would stop publications even when their verified data is identical. Comparing fewer result fields would require evidence that every consuming query can ignore the excluded fields.

## 10. Deliberately not handled

The Locations section accepts an action for a future placement review. The placement review interface and the Maps entry point are later work. The chart-only publication checks cover two charts. Mixed map plus chart and two-map publication cases are pending on the combined candidate.

## 11. Open questions

There are no open questions for the reviewer.

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Use an already-running local seeded workspace. The seed account is defined in `seed/SeedData.ts`. If the app needs starting, run the following from the repository root and open its printed address.

   ```sh
   pnpm dev
   ```

2. In **Data Sources**, choose **Add new dataset** and select `tests/data/gis/find-locations-addresses.csv` in the **Upload** panel. Click **Save Dataset** and open **Metadata**. Expect no **Locations** section before configuring locations.

3. If the local workspace has a dataset with saved location settings<sup> G4</sup> and an unanswered address, open its **Metadata** tab. The component checks in step 4 supply these states if the workspace has no configured example.
   - **Before this change:** Metadata had no Locations section. Editors opened the lookup from **Find locations from addresses** in the dataset actions menu.
   - **Now:** Confirm the match totals and settings under **Locations**. Select **Find 1 new location** or **Find N new locations**, check that the dialog opens at **Check and agree**, and close it there. Select **Change settings** and check that it opens at **Address**.

4. Check the status and count using the fixtures. These cover missing columns, unavailable reads, offline gating, focus, and the local count. The count can keep a number after returning zero address chains<sup> G1</sup>.

   ```sh
   pnpm test:frontend src/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection src/hooks/datasets/useMissingLocationCount
   ```

5. Check the refresh after either entry starts a run and after **Start over** replaces an opening.
   - **Before this change:** The dataset page took the run ID and associated it with the signed-in person when the response arrived. The modal already prevented the old opening from closing the new one.
   - **Now:** The mounted fixtures should follow the current run once and ignore a late start response from retired access.

   ```sh
   pnpm test:frontend src/views/DataManagerApp/DatasetMetaView/__tests__/locationsRunStartOver.integration.test.tsx src/views/DataManagerApp/DatasetMetaView/__tests__/locationsRunRefresh.integration.test.tsx
   ```

6. Check the two-chart publication across expiry and observer refetch.
   - **Before this change:** Even an equal reread of bound locations advanced the found-data version<sup> G3</sup> and invalidated the first chart’s source check.
   - **Now:** Expect one upload per chart dataset and a successful commit when the locations stay equal. Expect no dataset upload or commit when the results or settings change, or when an explicit invalidation intervenes.

   ```sh
   pnpm test:executed src/clients/__tests__/dashboardLocatedPublicationExpiry.integration.executed.test.ts
   ```

Browser, real basemap and end-to-end checks were not run.

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Address chain | The lookup texts for one distinct address, built from the configured address columns and country. The texts range from the most specific address available to broader areas. |
| **G2** Dataset access token | A value the app uses to check whether a dataset read or lookup start still belongs to the person’s current access to that dataset. |
| **G3** Found-data version | A number the query engine assigns to a dataset’s verified saved location results. A count or chart uses it to detect when its earlier results change or lose verification. The code calls it `foundEpoch`. |
| **G4** Location settings | The saved choice of address columns and country used to find locations for a dataset. |
| **G5** Match quality | The classification shown for a saved address result, such as an address match, a manual placement or a **Not found** result. |
| **G6** Saved outcome (saved answer, saved answers) | A stored result for a distinct address, including a location found or a record that it was not found. |
| **G7** Verified location reads | Reads of a dataset’s saved location settings<sup> G4</sup> and results that the query engine has checked for the current access and settings. |

</small>
