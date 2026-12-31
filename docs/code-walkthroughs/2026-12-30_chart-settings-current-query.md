# A chart's settings keep only its current query

<small>Prepared December 30, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>16</td><td>Insertions (+)</td><td>320</td></tr>
> <tr><td>Added</td><td>3</td><td>Deletions (-)</td><td>81</td></tr>
> <tr><td>Deleted</td><td>0</td><td>Net change</td><td>+239</td></tr>
> </table>

</small>

## 1. Purpose

A chart's settings keep only its current query. After a dashboard is saved, its offline label in the list follows the datasets in its current settings.

## 2. Background technical context

A dashboard's settings contain the page's content, including charts at the top of the page, inside layout blocks, or in page zones<sup> G2</sup>.

```text
shared/models/Dashboard/
└── collectDatasetIds/
src/clients/dashboards/
└── DashboardClient/ (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `collectDatasetIds` | Finds workspace dataset IDs in the JSON text of a dashboard's settings. |
| `DashboardClient` | Reads and writes dashboard rows. It uses the dashboard parsers to convert each row between the application and database shapes. |

</small>

## 3. Shape of the solution

The chart query editor sets the prompt when a user submits it and replaces the current SQL when generation succeeds. New charts from generated dashboard content and Data Explorer start with the prompt, SQL, and an empty `generations` array. The version 1 dashboard conversion creates that same query shape.

When a dashboard insert or update includes settings, `DashboardParsers` walks arrays and plain objects recursively before converting their keys for the database. For every `DataViz` block with a query object, it preserves the prompt and SQL and writes `generations: []`.

The dashboard list checks the saved settings for workspace dataset IDs and compares them with the IDs in the device's dataset cache<sup> G1</sup>. A dashboard shows **Offline ready** when all referenced datasets are cached or when the settings reference zero datasets. It shows **Partially offline** when some are cached, and displays the card without an offline label when it finds zero cached matches among the referenced datasets.

![Dashboard card showing the Offline ready label](2026-12-30_chart-settings-current-query-assets/dashboard-list-offline.png)
> *The dashboard list shows Offline ready for a chart whose query uses no workspace datasets.*

Questions for the reviewer:

There are no open questions for the reviewer.

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. With the seeded local database running, start the app and sign in with the primary test user in `seed/SeedData.ts`.

   ```sh
   pnpm dev
   ```

2. Open `/avandar-labs/data-explorer`. Select **Open**, **Import dataset**, and **Upload**. Upload `tests/data/small-california-covid-sample/small-california-covid-sample.csv`. Keep **This dataset can be stored in the cloud.** selected and select **Save Dataset**. Wait for the dataset's rows to appear.
3. Select **Save**, **Save to dashboard**, and **Create new dashboard** if the dashboard picker opens. Enter **Current query check** as the dashboard name and select **Create dashboard & save**.

4. In a fresh browser profile, sign in as the same user and open `/avandar-labs/dashboards`. Check that **Current query check** has no offline label while the dataset is unavailable on that device.
5. In the original profile, open **Current query check**, select its chart, and open **SQL**. Select **Edit query**, enter the query below, select **Save and re-run query**, then select the dashboard's **Save**. Reload the editor and check that the chart shows `2` and **SQL** shows the query you saved.

   ```sql
   SELECT 2 AS total
   ```

6. Reload `/avandar-labs/dashboards` in the fresh browser profile. Check that **Current query check** shows **Offline ready**.
7. Run the focused checks for query generation, chart settings on insert and update, and the version 1 dashboard save and reopen.

   ```sh
   pnpm test:frontend DashboardParsers.test.ts NLQueryPField.test.tsx savedDashboardUpgrade.integration.test.ts
   ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Dataset cache | The browser's local storage for workspace datasets. The dashboard list uses the dataset records for the signed-in user and current workspace. |
| **G2** Page zone | A named area of the page settings with its own list of blocks. |

</small>
