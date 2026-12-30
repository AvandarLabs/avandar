# A chart's settings keep only its current query

<small>Prepared December 30, 2026</small>

## 1. Purpose

A chart's settings keep only its current query. After a dashboard is saved, its offline label in the list follows the datasets in its current settings.

## 2. Background technical context

A dashboard's page data is a tree of blocks. A chart is a `DataViz` block, and its `nlQuery` holds a prompt, the SQL and a `generations` list. A chart can sit at the top of the page, inside layout blocks at any depth, or in a zone.

`DashboardParsers` converts a dashboard between the form the app uses and the form the database stores. Every save of a dashboard goes through its insert or update parser.

## 3. Shape of the solution

| Part | What it does |
| --- | --- |
| `shared/models/Dashboard/DashboardParsers/DashboardParsers.ts` | Walks the page data on insert and update, and sets `generations` to an empty list in every chart |
| `NLQueryPField.tsx` | Replaces the chart's SQL when a prompt generates a query |
| `buildPendingDashboardBlock.ts`, `createDataVizBlock.ts` | Create charts with an empty `generations` list |
| `AvaPageDataMigrationV1.ts` | Upgrades a chart to version 1 with an empty `generations` list |

In the current data version the list has the type `readonly never[]`, so adding an entry there is a type error. The saved shape and its schema version stay the same.

## 4. Tests

| Test | What it checks |
| --- | --- |
| `DashboardParsers.test.ts` | Charts at the top, inside layouts and in a zone, on insert and on update |
| `savedDashboardUpgrade.integration.test.ts` | A version 1 dashboard is saved and opened again |
| `NLQueryPField.test.tsx` | A prompt generates SQL for a chart |

## Appendix A. Manual testing

1. Open a dashboard in the editor and select a chart.
2. Enter a prompt and select **Generate Query**. The chart shows the new result.
3. Save the dashboard and reload the page. The chart shows the same result, prompt and SQL.
