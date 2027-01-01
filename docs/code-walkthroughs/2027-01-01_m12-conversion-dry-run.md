# How the dry run converts older pages

The dry run previews what a saved dashboard would look like as a data page. It reads an exported file and produces a Markdown report. The converter builds a page document in memory, validates it with the storage rules, and leaves the saved page untouched.

## From the export to a report

[The export query](../../scripts/dataPages/exportDataPages.sql) reads the saved pages and the available dataset column names in one read-only transaction. It recognizes both table names used during the data pages rename. The column list gives the converter enough information to check a saved filter's source field without loading dataset rows.

[`ava data-pages convert`](../../apps/ava-cli/src/DataPagesCli/ConvertDataPagesCli/ConvertDataPagesCli.ts) requires `--dry-run` and an export file. It starts [the repository script](../../scripts/dataPages/convertDataPagesDryRun.ts) with absolute paths. This lets the app and CLI use the same converter. The conversion command and its Vite script start without deployment env files.

The script validates the export once and handles each page independently. It puts `conversion-report.md` beside the export or under `--out`. The report destination and its private staging path must be ignored by Git when they are inside a worktree. A complete report replaces its predecessor in one rename. Conversion failures and unexplained comparisons are counted separately and both produce a nonzero exit status.

## From a saved config to a page document

[`makeConversionResultFromAvaPageConfig`](../../src/views/DataPageView/conversion/makeConversionResultFromAvaPageConfig.ts) starts with the original schema version. The [upgrade wrapper](../../src/views/DataPageView/conversion/upgradeStoredConfig/upgradeStoredConfig.ts) runs the existing migrations and repairs nested charts when their saved shape identifies a migration that the old slot traversal missed. This matters for pages whose root was upgraded and saved while older chart settings remained in a column. Current settings on neighboring charts are preserved.

The [block walker](../../src/views/DataPageView/conversion/convertBlocks/convertBlocks.ts) converts visible content in reading order and assigns IDs once. The same walk collects source chart props and filter controls, so a filter patch targets the chart's converted ID even when that chart shared its saved ID with another block. Rows nested in columns become vertical stacks. Unused slots and detached blocks contribute loss notices. If conversion leaves the page empty, it gets one blank paragraph. The converter checks storage validity before returning the document.

Converted charts retain their current query and readable visualization settings. When a saved column registry belongs to an edited query, conversion keeps only the IDs that the current query can match and writes their current names and expressions. Fixing a filter value in the query keeps the current registry when its saved IDs and names are unique. The report marks a page as having lost something if a chart uses a discarded binding. Embeds and typed tables use [gadget views](../../src/views/DataPageView/gadgets/GadgetViews/GadgetViews.ts) that draw from saved settings and request no data. They can display the existing filter explanation when a page filter is active.

## What the report can tell the owner

[Filter conversion](../../src/views/DataPageView/conversion/convertFilters/convertFilters.ts) checks which charts a saved control reached and which result columns it used. A control that still maps to a source field becomes a page or chart filter. A starting value on a computed result column can become a fixed condition around the chart query, with the value shown in the chart title. Where multiple controls target one field, the report records the retained control and any chart that keeps the other control as its own.

The dry run names charts whose results can differ when filtering moves before aggregation, when a chart shows a share of a total, or when filter matching or precedence changes. Some queries must continue filtering the result. For a result shape the converter cannot establish from the saved configuration or SQL, it reports material uncertainty and leaves scope resolution to the reader.

[The comparison](../../src/views/DataPageView/conversion/compareWithOldReaders.ts) checks chart IDs and dataset use per chart, map IDs, and the attribution of legacy filter targets. It accounts for individual hidden occurrences and ID changes. An unreadable query is reported for its chart so comparison can continue elsewhere on the page. [The Markdown report](../../src/views/DataPageView/conversion/makeConversionReport.ts) puts pages with the most serious outcomes first, with chart risk and filter tables above the per-page block counts.

## Verification

The [whole-page fixtures](../../src/views/DataPageView/conversion/__tests__/convertedPageStorage.integration.executed.test.ts) convert all 18 legacy block types and all six saved schema versions, then reopen the resulting JSON through the normal document reader. [DuckDB fixtures](../../src/views/DataPageView/conversion/__tests__/sameNumbers.integration.executed.test.ts) compare legacy and converted filters on the same synthetic rows. The [script fixtures](../../scripts/dataPages/__tests__/convertDataPagesDryRun.executed.test.ts) verify the offline runner, isolation of individual page failures, and report publication with concurrent or failed writes.
