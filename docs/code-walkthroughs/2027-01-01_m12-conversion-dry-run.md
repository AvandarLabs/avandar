# Previewing the conversion of saved dashboards

<small>Prepared January 1, 2027</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>135</td><td>Insertions (+)</td><td>17,924</td></tr>
> <tr><td>Added</td><td>96</td><td>Deletions (-)</td><td>159</td></tr>
> <tr><td>Deleted</td><td>0</td><td>Net change</td><td>+17,765</td></tr>
> </table>

</small>

## 1. Purpose

A dashboard owner needs to know which parts of a page will look or behave differently when it moves to the data page<sup> G4</sup> format. For example, two charts on a dashboard may compare different counties even though both controls filter the same dataset field. The dry run<sup> G5</sup> tells the owner whether those choices survive and which charts or content need attention before a conversion is saved.

This change:

- Gives owners an offline command that generates a private report from a saved export (§4).
- Converts saved dashboard content into page documents that pass the data page<sup> G4</sup> storage rules (§5).
- Preserves chart and page filter<sup> G7</sup> choices where possible and reports changes that can affect the numbers (§6).
- Checks dataset use, chart IDs, map IDs, and filter targets against the legacy dashboard readers (§7).
- Raises the TypeScript project build heap ceiling (§10.1).

## Decisions made for you

Made during planning and building so that work could continue. The owner has not
confirmed them.

### PX12. How many columns an author can put in a row (2026-12-26)

**Question.** The page format allows two or more columns in a row and sets no
upper limit. How many can an author make by adding or dropping blocks?

**Chosen.** Up to 6. A row that arrives with more, such as one from an old
dashboard, is kept as it is. Only adding another column to it is refused.

**Why.** Six equal columns are exact in the page format (200 of 1200 units
each). Today's Grid block allows up to 12 columns, so a limit of 4 would leave
rows on converted pages that nobody could build again. The evidence is thin: the
prototype stopped at 4 without giving a reason.

| Also considered | Why not |
| --- | --- |
| 4, as in the prototype | No row of five or six numbers |
| 12, as in today's Grid block | Columns too narrow to hold anything on most pages |

**Recommendation followed:** yes.

**Affects.** On a page of standard width six columns are about 120 pixels each,
so a big number has to be checked there for being cut off.

**To change it.** One constant. Lowering it later keeps the rows that exist.

### PX30. How many bars a chart shows (2026-12-26)

**Question.** A chart with 58 counties shows the top ones and says "Showing the
top 12 of 58". How many, and is it the same on every screen?

**Chosen.** A fixed limit for each kind of chart, the same on every screen and
on paper. It applies only to charts set up through the new form with "largest
first" or "smallest first". Dates, names in order, tables, charts written in SQL
and charts from old dashboards keep today's much higher limit. The published
page shows the same bars as the editor.

**Why.** Everyone who talks about the chart sees the same bars. "Top 12" is only
true when the bars are in order of size. An old dashboard with 58 bars must not
lose 46 of them, because converted pages have to show the same numbers as
before.

| Also considered | Why not |
| --- | --- |
| As many as fit the block's width | A phone would show fewer counties than the office sees |
| The fixed limit for every chart (recommended) | Would cut bars from old dashboards, and call the first dates "top" |

**Recommendation followed:** in part. The fixed limit, for fewer charts.

**Affects.** "The top rows that fit" in the design now means a number that fits
everywhere, not a measurement.

**To change it.** One number for each kind of chart.

### PX31. A filter when two datasets have a field with the same name (2026-12-26)

**Question.** Two datasets on a page both have a field called "county". The
author adds a County filter from one of them. Does the other dataset follow by
itself?

**Chosen.** No. The filter follows the dataset it was chosen from. Every block
on the other dataset says "Not filtered by County", tells the author that its
own County is not linked yet, and offers "Filter this too". One click adds that
whole dataset to the filter, as one undo. The list of fields names the data each
one belongs to.

**Why.** The spec leaves guessed links between datasets out and replaces them
with "suggestions that wait for a click". Two fields with one name can mean
different things, such as where a patient lives and where a hospital is, and a
wrong match gives believable wrong numbers. The message is still true, and the
fix is in the same line.

| Also considered | Why not |
| --- | --- |
| Follow both at once (recommended) | A guess that is applied without asking, which the spec rules out |
| Only the chosen dataset until linking arrives in M24 | The author would see the problem and have no way to fix it |

**Recommendation followed:** no, for the reasons above.

**Affects.** One more click for each further dataset. Once two datasets are
followed, the filter offers the values of both. Old dashboards are different: a
filter that worked on several datasets by name keeps doing so after conversion.

**To change it.** Fill in all matching datasets when a filter is made. Existing
filters keep their list.

### PX32. A filter that belongs to one block (2026-12-26)

**Question.** A chart can have a filter of its own. Can readers change it?

**Chosen.** Yes. A small chip under the block's title shows what the block is
filtered to and starts where the author left it. Changing it changes only that
block.

**Why.** Charts on today's dashboards can have such filters and readers can
change them. Converted pages have to keep that.

| Also considered | Why not |
| --- | --- |
| Fixed by the author, with "Always shows Kern" | Takes away something readers can do today |

**Recommendation followed:** yes.

**Affects.** An author who wants a chart that always shows one county chooses
that in the chart's question or SQL, not with a filter.

**To change it.** Hide the chip for readers. Saved pages are not affected.

### PX33. A page filter and a block's own filter on the same field (2026-12-26)

**Question.** The page is filtered to one county and a chart has its own County
filter. Which one counts?

**Chosen.** The block's own, also while its chip says "All". The block says that
it is not filtered by the page's County because it has its own. When an old
dashboard had both on one field with different starting values, its numbers can
change, so the conversion report names that chart.

**Why.** Two different counties at once leave an empty chart. If the page took
over whenever the block's chip is at "All", the chip would say "All" above
numbers for one county.

| Also considered | Why not |
| --- | --- |
| Both apply, as on old dashboards | Often leaves nothing to show, without saying why |

**Recommendation followed:** yes, and added the report for old dashboards.

**Affects.** One more reason in the line that says why a block does not follow.

**To change it.** One rule, in one place.

### PX36. Titles of old charts (2026-12-26)

**Question.** Charts on old dashboards have no title for readers. The question
they were made from is seen only in the editor. The converted chart is named
after that question. Is the name shown?

**Chosen.** No. It is stored for search, comments and lists, and the page looks
as before. The author can show it with one switch. The only exception is a chart
with a fixed value from an old filter, described in PX37.

**Why.** A dashboard that nobody edits has to look the same to readers. A
question typed for the assistant was never written for them.

| Also considered | Why not |
| --- | --- |
| Shown as a title | Puts new text on published pages that nobody checked |

**Recommendation followed:** yes.

**Affects.** Converted charts have "Show title" turned off.

**To change it.** One value in the converter, before old pages are moved.

### PX37. An old filter on a column that a query computes (2026-12-26)

**Question.** On an old dashboard a filter can work on a column that the chart's
query computes, such as a month made from a date. New filters work only on
fields of the data. What happens to such a chart?

**Chosen.** The chart stops following and says so. The filter's starting value
becomes a fixed part of its query, so its numbers stay the same. A chart with
such a fixed value shows its title, ending with the value, such as "Cases by
county (Month: December)". The report names every chart that stops following,
with or without a fixed value.

**Why.** The numbers readers see first do not change. Without the title, the
chart would say "Not filtered by Month" while it silently shows only December.
No block may be silent about what it shows.

| Also considered | Why not |
| --- | --- |
| It stops following, and its numbers change to all rows | Published numbers must not change on their own |
| Keep the numbers but say nothing on the page (recommended) | Readers would take December for the whole year |

**Recommendation followed:** in part. The same, and the fixed value is visible.

**Affects.** Nobody knows yet how many charts this touches. If the report on
real dashboards lists many, following computed columns should be looked at again
before everyone is moved.

**To change it.** In the converter, before old pages are moved. After that, page
by page.

### PX38. Old page widths in percent (2026-12-26)

**Question.** A width of 100% becomes Full, and a width in pixels becomes the
closest of the three. What about other percentages?

**Chosen.** Always Full, and the report lists the page with its old width.

**Why.** A width in percent grows with the window, and so does Full. The closest
width in pixels depends on a window size that nobody stored. The evidence is
thin, and a page that is too wide is a smaller problem than charts that are
squeezed.

| Also considered | Why not |
| --- | --- |
| The closest of the three for a window of 1,440 pixels | Depends on a guess, and could turn a page of charts into a narrow one with larger text |

**Recommendation followed:** yes.

**Affects.** A page set to 50% becomes clearly wider. The author can choose
another width in Page setup.

**To change it.** One rule in the converter, before old pages are moved.

### PX39. An old column with nothing in it (2026-12-26)

**Question.** An old dashboard can have an empty column beside filled ones. Is
it kept?

**Chosen.** Yes. It becomes a column with one blank line, and the others keep
their width. On a phone, where columns stack, it takes no space.

**Why.** Someone may have used it to keep charts from stretching. The page then
looks as before.

| Also considered | Why not |
| --- | --- |
| It is removed and the others widen | Changes the look of a page nobody edited |

**Recommendation followed:** yes, and added the phone.

**Affects.** The author can delete the column with one step.

**To change it.** One rule in the converter, before old pages are moved.

### PX40. What the dry run writes (2026-12-26)

**Question.** The dry run shows what converting old dashboards would change. In
what form?

**Chosen.** One Markdown report, sorted by how much each page changes. The
command refuses to write it into a Git repository, unless Git ignores that
place. The instructions tell the owner to keep the export of their dashboards
out of the repository too. There is no JSON file.

**Why.** The owner has to read this report before everyone is moved, so it has
to be easy to read. Nothing planned reads a JSON file: the later conversion runs
the converter again on the pages as they are then. A second file with real page
titles is one more to look after.

| Also considered | Why not |
| --- | --- |
| Markdown and JSON (recommended) | No planned reader for the JSON |
| Only text in the terminal | Too long to read there, and gone afterwards |

**Recommendation followed:** in part. Without the JSON.

**Affects.** The converter's list of changes is still available to code and
tests.

**To change it.** Adding a JSON file later is a small change.

### PX137. An old dashboard with two filters on the same field (2026-12-31)

**Question.** An old dashboard can have two filters on the same field, for
example two County filters. Today both work at once. A chart that follows both
shows only what both let through, and two charts that each follow a different
one show a comparison. A new page has at most one page filter for a field, and a
chart has at most one filter of its own for it. Which of the two stays, and what
happens to a chart that followed only the other one?

**Chosen.** **The first filter on the page that has a starting value stays, or
the first one when none has.** A chart that followed only the other one keeps
that one as its own filter, with its starting value. Its numbers stay, and
readers can still change it. A chart that followed both now follows only the one
that stays. The other filter gives up only the field they share: if it also
works on other fields, it stays on the page for those. When a chart ends up with
two filters of its own on one field, the same rule decides between them, and
those it had before come first. The conversion report names the page, both
filters, both starting values, which one stayed and every chart that got a
filter of its own. A chart is listed under "numbers may change" when it lost one
of two filters with different starting values.

**Why.** The numbers readers see first stay the same, with one exception: a
chart that followed two filters with different starting values. Today such a
chart shows only what both let through, which is often nothing. A filter without
a starting value changes nothing until someone uses it, so keeping the one that
has a value keeps the numbers. A comparison of two counties stays a comparison.

| Also considered | Why not |
| --- | --- |
| Keep the first one and drop the other everywhere | A comparison of two counties would become the same county twice. The report would say so, but nobody could have such a page converted correctly |
| The same as chosen, but a page whose two filters have different starting values is listed as failed | That page would not be converted at all, although everything on it can be kept except what two filters did together. The report names it either way, before anything changes |
| Keep both on the page, each for the charts that followed it | Two chips for one field. A click on a county, or a link that brings one along, would not know which of the two to set |
| Only name such pages for now, and add the rule when the report finds one | The report is read shortly before everyone is moved. The change would then hold that up |

**Recommendation followed:** yes. Added: the other filter gives up only the
shared field, the same rule for a chart that ends up with two filters of its
own, and equal starting values are not listed.

**Affects.** The bar of such a page shows one chip for the field. A chart that
keeps the other filter shows it under its title and says that it is not filtered
by the page's County. When several charts followed the other filter, readers
change it in each of them separately. Nobody knows yet whether a real dashboard
has two filters on one field. The report will show it.

**To change it.** One rule in the converter, before old pages are moved. After
that, page by page.

### PX138. An embedded web page or a typed table while a filter is in use (2026-12-31)

**Question.** Old dashboards can hold two kinds of blocks that read no data: a
web page from elsewhere, shown inside a frame, and a table whose values someone
typed in. Converted pages keep both, and nobody can add new ones. While a filter
is in use, every chart that it does not reach says "Not filtered by County". Do
these two say it as well? Old dashboards say nothing there.

**Chosen.** **Yes. While a filter is in use, both say "Not filtered by County",
like a chart that does not follow it.** No reason is added, for readers or for
the author, because there is nothing to change. While no filter is in use,
nothing is shown. Text and pictures say nothing, as before.

**Why.** The old block for web pages was offered for "a visualization or
external content", so what it shows can be a chart. A typed table can hold
numbers. Someone who chose Kern and sees either one without a word would take it
for Kern's. The line is true every time, and it is there only while a filter is
in use. Charts that a filter never reached also start to say so once they are
converted.

| Also considered | Why not |
| --- | --- |
| They say nothing, as on old dashboards | The page would look as before, but the table under a filter set to Kern is not Kern's, and nothing would say so |
| Only the typed table says it | A frame can show a chart from another site. Readers cannot tell that the filter does not reach into it |
| Say it with a reason, such as "This comes from another website." | The author put the block there and knows it. They could do nothing about it, and it would be more text in every language |
| Let the author turn the line off for one block | It could then be turned off above numbers too. It can be added later if the line gets in the way |

**Recommendation followed:** yes.

**Affects.** Converted pages with one of these two kinds and a filter. When the
filter has a starting value, the line is there as soon as the page opens. Above
a video or a form it is true but not needed.

**To change it.** One condition in the rule that decides which blocks say it.
Saved pages are not affected.

### PX140. A chart on an old dashboard that has a query but no question (2027-01-01)

**Question.** A chart on an old dashboard has a question and a query. When the
question was left empty, the dashboard does not draw the chart, even if it has a
query. In its place stands a card: "Add a prompt and generate SQL to configure
this visualization." New pages draw every chart that has a query. What becomes
of such a chart when the dashboard is converted?

**Chosen.** **It becomes an empty spot in the same place, like a chart that nobody
finished.** Readers see nothing there. The author sees the card for setting up a
chart, and can set it up or delete it. The old query is not carried over. It
stays in the stored copy of the old dashboard. The conversion report lists the
chart under "something lost", so that someone looks at it before anything is
converted for real. A question of only spaces counts as a question, as today: the
old dashboard draws that chart, and the new page does too.

**Why.** Converting must not show readers something that the dashboard does not
show today. On the old dashboard this chart looks exactly like one that has neither a
question nor a query, and that one already becomes an empty spot. The place also
tells the author that something was there.

| Also considered | Why not |
| --- | --- |
| Leave the chart out completely, like content in unused columns (recommended) | Readers would see the same. But content in unused columns cannot be seen by the author either, while this chart has a visible place on the old dashboard. It would be gone from the page, and only the report would say so |
| Draw the chart from its query, and list it in the report | Results that the dashboard does not show today would appear when it is converted, without anyone having chosen that |
| Keep the query in the empty spot, switched off until the author turns it on | The page format has no such switch, and that format is fixed. A new setting for a few old charts is not worth a change to it |

**Recommendation followed:** in part. As recommended, nothing new appears and
the report lists the chart. But its place stays on the page.

**Affects.** Old dashboards with such a chart. Readers no longer see the card with
the hint. A heading with nothing else under it is left out for them too, as above
every empty spot. To get the chart back, the author sets it up again. Nobody knows
yet whether a real dashboard has one. The report will show it.

**To change it.** One rule in the converter, before old dashboards are
converted for real. After that, page by page, from the stored copy.

## 2. Background technical context

```text
apps/ava-cli/src/
└── DataPagesCli/                         (changed)
scripts/
└── dataPages/                            (new)
shared/models/DataPage/
├── DataPageDocument/
├── filters/BlockFilterScope/
└── gadgets/
    ├── ChartGadgetDescriptor/
    ├── GadgetDescriptors/                (changed)
    └── GadgetSql/
src/views/
├── DataPagesApp/
│   ├── AvaPage/migrations/
│   └── DataPageFilterStateManager/
│       └── applyDataPageFiltersToSql/
└── DataPageView/
    ├── conversion/                       (new)
    └── gadgets/                          (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `DataPagesCli` | The command-line entry point for data page<sup> G4</sup> operations. It starts the dry run<sup> G5</sup> from a local export. |
| `scripts/dataPages` | The export query and offline runner used to produce a conversion report. |
| `DataPageDocument` | The model and storage rules for the new page format. The converter checks its proposed page against those rules. |
| `BlockFilterScope` | Determines which filters apply to a gadget<sup>G6</sup>. |
| `ChartGadgetDescriptor` | Reads a chart’s saved query and visualization settings for page readers. |
| `GadgetDescriptors` | The registry of supported page gadget<sup>G6</sup> types and their data needs. It includes the converted embed and typed table<sup> G10</sup>. |
| `GadgetSql` | Inspects chart SQL for source datasets and where a filter can apply. |
| `AvaPage/migrations` | The version upgrades for saved dashboards. The converter applies these before translating their content. |
| `applyDataPageFiltersToSql` | Applies a legacy control to an existing query result by column name. |
| `conversion` | The code that turns a saved dashboard into a page document and compares it with legacy readers. |
| `DataPageView/gadgets` | The views and loading code for page gadgets<sup>G6</sup>. `GadgetFrame` selects the frame that displays the gadget content, controls, and filter notice. |

</small>

## 3. Shape of the solution

A successful conversion produces a page document and a record of what changed in memory. The converter first upgrades the saved dashboard configuration, then visits its visible content blocks and assigns their page IDs. Filter conversion needs the chart IDs assigned in that pass, and the comparison needs the finished document. Only the report reaches disk.

```mermaid
stateDiagram-v2
  direction TB
  state "Saved config" as Saved
  state "Upgraded config" as Upgraded
  state "Page document" as Built
  state "Page compared" as Compared
  state "Page failed" as Failed
  [*] --> Saved
  Saved --> Upgraded: Upgrade succeeds
  Saved --> Failed: Unreadable config
  Upgraded --> Built: Filter settings valid
  Upgraded --> Failed: Invalid filter settings
  Built --> Compared: Storage check passes
  Built --> Failed: Storage check fails
  Compared --> [*]
  Failed --> [*]
```
> *The runner records each failed page and continues. An exception during conversion or comparison also fails that page. A reader mismatch belongs to the comparison outcome.*

## 4. The offline command writes one report from an export

### 4.1 The export and dry run are separate operations

The owner runs the SQL export separately and passes its file to the conversion command. The export contains saved configuration and dataset field names. The dry run<sup> G5</sup> uses those names to compare saved references without loading dataset rows.

#### Step 1. `exportDataPages.sql`

The [export query](../../scripts/dataPages/exportDataPages.sql) uses a repeatable-read, read-only transaction and chooses `public.data_pages` or `public.dashboards` according to which name is present. It skips empty saved configs and collects field names from workspaces represented in the selected table, excluding list-typed dataset fields. The operator saves that JSON before starting the command. Without both inputs, the runner cannot use one snapshot's saved configurations and field names to identify filter targets.

#### Step 2. `ava data-pages convert`

The [conversion command](../../apps/ava-cli/src/DataPagesCli/ConvertDataPagesCli/ConvertDataPagesCli.ts) requires `--dry-run` and `--from-file`. It resolves paths from the operator's directory before starting the Vite-backed script from the repository root, with deployment environment setup skipped. Without that resolution, changing directories for the script could send it to a different input or output.

#### Step 3. `runDryRun`

The [file reader and runner](../../scripts/dataPages/convertDataPagesDryRun.ts) opens the supplied export for reading and validates the version-1 JSON. Each entry under `pages` contains `id`, `workspaceId`, `name`, `visibility`, and `config`. The `datasetColumns` object maps dataset IDs to field names. Without validation, malformed exports could reach the converter as page data. An unreadable configuration becomes one failed page entry, so later pages still appear in the report. The runner passes each configuration and the field lists to `makeConversionResultFromAvaPageConfig`. For a successful conversion, it passes the original configuration, converted document, and list of changes to `compareWithOldReaders`. The runner counts page failures and comparison mismatches separately and returns exit status 1 for either.

#### Step 4. `ConversionReportFiles.writePrivateReport`

The [report writer](../../scripts/dataPages/ConversionReportFiles.ts) receives the complete Markdown after the runner evaluates every page. It writes `conversion-report.md` beside the export unless the operator supplies `--out`. Staging the formatted report beside the destination lets the writer publish it in one rename. Writing entries directly to the final file could leave a partial report after a failure.

#### The writer rejects a report destination that points to the export

The runner resolves both paths before reading the export. The writer checks again when it writes the report, using the file identity captured when the runner opened the export to reject an existing destination that points to the same file. It also rejects a destination that is a symlink or an existing file with multiple links.

#### The writer stages a private report before replacing the previous file

Inside a worktree, the runner requires an ignored, untracked destination. The writer creates an ignore rule in the staging folder, checks the staging path against Git, and writes with owner-only permissions. It rechecks the destination immediately before rename. If a check or rename fails, the previous report stays in place and the writer attempts to remove the staged copy. If it cannot unlink that copy, the error names its location.

### 4.2 A run can report a failed page and still finish the file

A synthetic export with `Synthetic dashboard` and `Unreadable fixture` reached the reporting step. The first had a version-5 root and one paragraph. The second supplied `null` for its configuration. Both records fit the export envelope, so the runner could inspect them independently. The report put the failed page first and the command printed `1 converted, 1 failed, 0 mismatches` before returning 1.

```mermaid
stateDiagram-v2
  state "Output destination checked" as Destination
  state "Complete report written to private staging file" as Staged
  state "Report published by rename" as Published
  state "Writer attempts to remove staged report" as Cleanup
  [*] --> Destination
  Destination --> Staged
  Staged --> Published: Destination passes checks and rename succeeds
  Staged --> Cleanup: Destination check or rename fails
  Published --> [*]
  Cleanup --> [*]
```
> *A complete staged report replaces the previous report in one rename after the destination checks pass.*

## 5. The converter builds a storable page from visible saved blocks

### 5.1 The saved dashboard version and each nested chart determine which upgrades run

[The legacy version wrapper](../../src/views/DataPageView/conversion/upgradeStoredConfig/upgradeStoredConfig.ts) invokes the existing dashboard upgrades and keeps the original schema version in its return value. The report takes its version from the original configuration. A saved Puck configuration has page settings at `root`, top-level blocks in `content`, and optional detached `zones`. Earlier upgrades missed some nested chart settings, so the wrapper uses each nested chart's original properties to identify older shapes that remain after the root moves forward. A chart with a saved `prompt` and `sql` but no newer query or visualization fields can use the old migration. A sibling with current chart settings keeps them.

### 5.2 The visible block walk assigns the IDs that filter conversion uses

**File: `src/views/DataPageView/conversion/convertBlocks/convertBlocks.ts`**

```typescript {6,8}
export function convertBlocks(options: Readonly<ConvertBlocksOptions>): {
  blocks: DataPageDocument.Block[];
  changes: ConversionChange[];
} {
  ...
  _collectSavedIds({ content, savedIds });

  const claimId = _makeIdAllocator({ ids, savedIds, changes });
  ...
}
```

The allocator reserves visible saved IDs before creating any replacements. Given three visible blocks named `same`, `same`, and `same--2`, it keeps `same` for the first, assigns `same--3` to the duplicate, and leaves `same--2` for the last block. A generated ID for a layout column follows the same reservation rule. The walk hands filter conversion the chart's assigned ID so its filter patch reaches the correct occurrence. The [ID fixtures](../../src/views/DataPageView/conversion/convertBlocks/__tests__/convertBlocks.ids.test.ts) exercise both kinds of collision.

The converter visits displayed slots in reading order. Outside a column, a layout with multiple columns becomes rows. A single-column layout or a layout already inside a column becomes a stack of its contents. The report calls out multi-column layouts that become a stack inside a column, omitted content in unused or detached slots, and layout changes such as sidebar ordering on phones. Text and pictures retain their content where the new format can represent it, including horizontal alignment as start or end and a picture's HTTP or HTTPS address. The header and style conversion chooses the closest page width for a pixel width and reports differences. A page whose conversion yields no visible blocks gets one blank paragraph. The [whole-page entry point](../../src/views/DataPageView/conversion/makeConversionResultFromAvaPageConfig.ts) checks the converted `DataPageDocument` with `getStorageProblems`. The document contains a header, style, blocks, and page filters<sup> G7</sup>, while chart filters<sup> G1</sup> and exceptions stay on chart blocks. An unreadable configuration or a document that fails validation produces a failed report entry. A document that passes goes to the legacy comparison.

### 5.3 Charts and maps retain their references, and embeds and typed tables use saved content

Converted charts keep the current query, saved question, and readable visualization settings. A chart with nonblank SQL and a question saved as the empty string becomes an empty chart at the same position, and the report records the query removal. When the saved question contains only whitespace, the converter keeps the SQL and omits both the question and the chart name derived from it. If a chart's saved column IDs<sup> G2</sup> describe a previous query, conversion keeps the IDs it can match to the current query. It reports discarded IDs that the chart uses to draw. When the converter preserves a computed-column filter's<sup> G3</sup> starting choice as a fixed condition, it wraps the chart's query in another query that selects all its result columns<sup> G8</sup>. A current registry with unique IDs and names can update its query key to follow that wrapper. [Chart conversion](../../src/views/DataPageView/conversion/convertGadgetBlock/convertGadgetBlock.ts) and [fixed chart filters<sup> G1</sup>](../../src/views/DataPageView/conversion/convertFilters/ChartFilterQuery.ts) implement these two paths.

A converted map keeps its map reference and reader settings. An embed keeps its supported web address. The browser opens that address in a sandboxed iframe when it renders the block. A typed table<sup> G10</sup> uses the same delimiter and trimming rules as the old dashboard and stores the parsed cells and the header-row setting. The view registry marks both kinds as unavailable for new blocks. Their descriptors return a `none` load request. The saved web address or table cells determine readiness, so a ready gadget<sup>G6</sup> can appear without waiting for the dataset loader. [Gadget views](../../src/views/DataPageView/gadgets/GadgetViews/GadgetViews.ts) and [gadget loading](../../src/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult.ts) connect those settings to the frame.

## 6. Converted filter controls follow the fields their charts used

### 6.1 The converter inspects chart queries, merges page controls, and updates chart filters

Filter conversion starts with the visible control and chart occurrences from the block walk. The old control matches a chart result column<sup> G8</sup>. The new page filter<sup> G7</sup> usually needs the dataset and source field<sup> G9</sup> that supply that column. An exported field list, the saved query, and any current column registry give the converter evidence for that connection.

#### Step 1. `inspectChart`

[Chart inspection](../../src/views/DataPageView/conversion/convertFilters/inspectLegacyFilters.ts) runs after the block walk identifies the visible controls and charts. It reads which controls each chart followed and asks [the chart query analysis](../../src/views/DataPageView/conversion/getChartFilterEffects/getChartFilterEffects.ts) what each control could reach. The converter forms page filter<sup> G7</sup> candidates from these per-chart results. Without that evidence, a saved name alone could point to a calculated value or a field the chart never used. For example, a chart that selects `county AS place` directly from one dataset can match the `place` control to that dataset's `county` field when the chart supports filtering its source rows. With a schema-qualified dataset, the chart instead keeps an active `place` choice as a condition on the query result.

#### Step 2. `LegacyFilterMerges.mergePageCandidates`

[The merge rules](../../src/views/DataPageView/conversion/convertFilters/LegacyFilterMerges.ts) run once chart inspection has supplied the candidates and their dataset fields. The merge hands surviving page controls and any copies of displaced choices to chart conversion. Without the merge, multiple controls could target the same field and chart conversion would have no selected page control to check.

#### Step 3. `getChartChange`

[Chart filter<sup> G1</sup> conversion](../../src/views/DataPageView/conversion/convertFilters/convertChartFilters.ts) needs the merged controls to decide what each chart should still follow. It uses `BlockFilterScope` to check what the controls reach with the converted query and the chart's own filters. Its changes are applied to the chart by the ID from the block walk. Without this step, a page control could reach a chart it had skipped before, and a starting choice on a computed result could disappear. The converter can keep that choice in a query wrapper, disclose it in the chart name, and report the loss of a live control.

#### Each dataset field has at most one page control

The merge chooses the first control with a starting value for each field, falling back to the first control in page order. A losing control drops only its overlapping field. If `County A` starts at Alpine and `County B` starts at Kern on that same field, A stays on the page. A chart following only B can keep B as its own filter at Kern. A chart following both keeps A in this example. The former conjunction excluded all rows, so the report flags a possible change to that chart's numbers. Identical starting predicates do not trigger that merge warning.

#### Charts can turn off a page control that previously missed them

When inspection confirms a control did not match a chart's result column<sup> G8</sup> and the merged control would reach the chart, chart conversion adds an exception. If the result columns remain uncertain and the control could affect the chart, the report warns about that uncertainty. Chart conversion also checks whether the page control can reach another field or miss the original one, and whether a chart's own filter takes precedence over a page control it previously combined with.

```mermaid
flowchart TD
  A["Legacy control and saved chart query"]
  B{"What did the control reach?"}
  S["Verified source field becomes a candidate filter target"]
  C["Computed result with a starting choice can become a fixed query condition"]
  N["Confirmed absence can turn the converted page filter off for this chart"]
  U["Uncertain result shape can produce a report warning"]
  A --> B
  B --> S
  B --> C
  B --> N
  B --> U
  S ~~~ C
  C ~~~ N
  N ~~~ U
```
> *A target needs evidence connecting the chart's old result column<sup> G8</sup> to a source field<sup> G9</sup>. The converter records separate outcomes for computed, missing, and uncertain results.*

### 6.2 A direct grouping key can keep its totals when the predicate moves

[The query shape check](../../src/views/DataPageView/conversion/isSameAsFilteringResult/isSameAsFilteringResult.ts) distinguishes filters on the existing result from filters that can move to source rows. Suppose a chart groups two Kern rows with values 2 and 3 and one Alpine row with value 7 by county. The old result filter keeps the Kern group with a sum of 5. Applying the same predicate to the input keeps both Kern rows and removes Alpine, so grouping still yields Kern with a sum of 5. With no Kern rows, both forms yield no Kern group.

That equivalence depends on keeping the same predicate and discarding entire groups without changing any surviving group. A share of all counties can change when the source filter removes Alpine from the denominator. A limit or window can change when applied to fewer source rows. The equivalence check drives warnings. A query with a limit or window can still move its filter to source rows and produce a warning. If the reader cannot apply a source filter, for example because the query qualifies the dataset with a schema, a supported filter stays on the result. The [executed filter fixtures](../../src/views/DataPageView/conversion/__tests__/sameNumbers.result.integration.executed.test.ts) compare the two forms using synthetic rows.

## 7. The report distinguishes expected conversion changes from reader mismatches

The converter records anticipated losses and changes before the [legacy comparison](../../src/views/DataPageView/conversion/compareWithOldReaders.ts) checks the result. The comparison uses each visible block occurrence and its allocated block ID to account for reported removals and ID repairs. With the IDs in §5.2, the comparison can pair three visible charts with `same`, `same--3`, and `same--2` in order. A reported removal for a hidden block named `same` can account for that hidden occurrence while the visible chart named `same` still needs a match.

| Saved dashboard | Converted data page |
| --- | --- |
| `collectDataVizNodes` finds saved chart occurrences. `analyzeDataPageCharts` reads their upgraded queries for dataset references. | The comparison checks the matching chart ID and applies the same analyzer to the converted query. A matched empty chart can account for an explicitly removed query. |
| `DataPageMapBlocks` finds map references in saved blocks. | The comparison checks the map ID per converted block occurrence. |
| The comparison recomputes which fields a saved control could reach through a chart’s result column<sup> G8</sup> using `getChartFilterEffects` and the exported field names. | It checks the converted filter's source targets and accounts for target changes the converter reported. |

When a query cannot be analyzed, comparison records the reason for that chart and continues. The report sorts pages from failure through loss, possible numerical change, visible difference, and matching conversion. The [report formatter](../../src/views/DataPageView/conversion/makeConversionReport.ts) lists warnings about chart totals, charts that stop following a filter, and merged controls before the per-page block counts. A known loss can appear with a successful exit. A failed page or unexplained reader mismatch returns status 1. Zero mismatches means the reference checks agreed after accounting for the reported changes.

## 8. What the owner sees in a report and on a converted gadget

The command help lists `--dry-run`, `--from-file`, and `--out`. With the synthetic paragraph fixture in Appendix A, the terminal prints `1 converted, 0 failed, 0 mismatches` and exits with status 0. The report records one page and shows its block type change alongside its outcome.

```text
### Synthetic dashboard (demo)
- Outcome: same
- Visibility: draft. Version: 5
- Blocks before: {"ParagraphBlock":1}
- Blocks after: {"paragraph":1}
```

The [gadget<sup>G6</sup> frame fixture](../../src/views/DataPageView/gadgets/GadgetFrame/__tests__/GadgetFrame.legacy.test.tsx) checks the filter notice for both gadgets in edit and read modes. A screenshot is unavailable because the dry run<sup> G5</sup> keeps converted pages in memory and the application has no route that opens the resulting document.

```text
County has an active choice of Kern

+------------------------+  +------------------------+
| Embedded page          |  | County      Cases      |
|                        |  | Alpine      7          |
| Not filtered by County.|  | Not filtered by County.|
+------------------------+  +------------------------+

County has no active choice

+------------------------+  +------------------------+
| Embedded page          |  | County      Cases      |
|                        |  | Alpine      7          |
+------------------------+  +------------------------+

Embedded page stands for the contents of the saved iframe.
Missing widget content hides that gadget and its notice in read mode.
```

## 9. Conversion choices and their consequences

- **Owners review a file before any saved page is moved.** A live conversion would couple inspection to changes in the workspace. Reading saved configurations and validating documents in memory gives owners a review point before a separate storage flow.
- **A chart can keep a displaced page filter<sup> G7</sup> as its own filter.** Dropping the second control everywhere would collapse a comparison such as Alpine and Kern. Supporting both as page controls would require rules for choosing which control a link or a chart click sets.
## 10. Limits of the preview

The export supplies field names and saved settings. It cannot show which stored text values have leading or trailing spaces or prove the runtime numbers for a workspace. The report calls out the new matching behavior for select filters at the top and uses evidence from the configuration and query shape for chart-level warnings. The dry run<sup> G5</sup> checks document storage rules in memory. Opening an older dashboard in the new editor, saving a converted page, and switching over readers belong to the later storage and release work.


Charts in the preview can identify result columns<sup> G8</sup> by name. The column-name repair belongs to the later work that stores converted pages.

### 10.1 TypeScript heap for the project build

The branch also changes [the project scripts](../../package.json) outside the conversion plan. The converter adds TypeScript across many files, and the heap ceiling applies to the whole project build. Both `pnpm type-check` and the deploy build call `build:types`, which runs TypeScript with `--max-old-space-size=5120`. The type-check path passes `--noEmit`. The deploy build runs Vite after TypeScript succeeds.

## 11. Open questions

There are no open questions for the reviewer.

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. From the repository root, install dependencies and build the CLI from this checkout.

   ```sh
   pnpm install --frozen-lockfile
   ```

   ```sh
   pnpm --filter @avandar/ava-cli build
   ```

2. Create a temporary folder with a synthetic version-5 dashboard and keep a copy for the byte comparison after conversion.

   ```sh
   convert_check_dir="$(mktemp -d)"
   cat > "$convert_check_dir/export.json" <<'JSON'
   {
     "version": 1,
     "pages": [{
       "id": "demo",
       "workspaceId": "fixture",
       "name": "Synthetic dashboard",
       "visibility": "draft",
       "config": {
         "root": {"props": {"schemaVersion": 5}},
         "content": [{
           "type": "ParagraphBlock",
           "props": {"id": "intro", "text": "Sample text", "align": "right"}
         }]
       }
     }],
     "datasetColumns": {}
   }
   JSON
   cp "$convert_check_dir/export.json" "$convert_check_dir/export.before.json"
   ```

3. Check the command help for the three flags, then omit `--dry-run` to check for exit status 1 and no report. The previous CLI offered only `data-pages copy-files`. This checkout adds the offline conversion subcommand.

   ```sh
   node apps/ava-cli/dist/main.cjs data-pages convert --help
   ```

   ```sh
   node apps/ava-cli/dist/main.cjs data-pages convert --from-file "$convert_check_dir/export.json"
   ```

4. Run the dry run<sup> G5</sup> and open its Markdown report. Expect exit status 0, one converted page, zero failures and mismatches, and a change from one `ParagraphBlock` to one `paragraph` in the block counts. The byte comparison should return status 0.

   ```sh
   node apps/ava-cli/dist/main.cjs data-pages convert --dry-run --from-file "$convert_check_dir/export.json"
   ```

   ```sh
   cmp "$convert_check_dir/export.json" "$convert_check_dir/export.before.json"
   ```

   ```sh
   cat "$convert_check_dir/conversion-report.md"
   ```

5. Add a second page with an unreadable configuration and choose a separate report folder. Expect exit status 1 with one failed page, one converted page, and both pages in the report, with the failed one first.

   ```sh
   node --input-type=module -e '
     import { readFileSync, writeFileSync } from "node:fs";
     const [input, output] = process.argv.slice(1);
     const data = JSON.parse(readFileSync(input, "utf8"));
     data.pages.push({...data.pages[0], id: "bad", name: "Unreadable fixture", config: null});
     writeFileSync(output, JSON.stringify(data));
   ' "$convert_check_dir/export.json" "$convert_check_dir/mixed.json"
   ```

   ```sh
   node apps/ava-cli/dist/main.cjs data-pages convert --dry-run --from-file "$convert_check_dir/mixed.json" --out "$convert_check_dir/mixed"
   ```

   ```sh
   cat "$convert_check_dir/mixed/conversion-report.md"
   ```

6. Run the whole-page storage fixture to verify all 18 legacy block kinds, the unversioned format and versions 1 through 5, and round-trips through the normal document reader.

   ```sh
   pnpm test:executed src/views/DataPageView/conversion/__tests__/convertedPageStorage.integration.executed.test.ts
   ```

7. Run the legacy-reader and filter comparisons. Verify that duplicate IDs and skipped slots are accounted for, duplicate filter defaults retain the chosen value, and changes in chart results appear in the report. The executed tests compare legacy and converted SQL against the same synthetic rows.

   ```sh
   pnpm test:frontend src/views/DataPageView/conversion
   ```

   ```sh
   pnpm test:executed src/views/DataPageView/conversion/__tests__/sameNumbers
   ```

8. Exercise the embed and typed table<sup> G10</sup> in their component fixtures. Expect **Not filtered by County.** when County has a choice, no filter caption when it has no choice, and no reader block when its content is missing. The data hook fixture verifies that neither gadget<sup>G6</sup> calls the dataset loader.

   ```sh
   pnpm test:frontend GadgetFrame.legacy.test.tsx EmbedGadgetWidget.test.tsx StaticTableGadgetWidget.test.tsx useGadgetResult.test.tsx BlockFilterSettings.test.tsx
   ```

9. Run the report file tests. Expect checks for ignored and untracked paths, the export's unchanged bytes, and successful cleanup after concurrent or failed writes.

   ```sh
   pnpm test:executed scripts/dataPages/__tests__
   ```

10. Check the TypeScript heap change outside the conversion plan. Expect the project check to finish successfully and the command line to include `--max-old-space-size=5120`.

   ```sh
   pnpm build:types --noEmit
   ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Chart filter | A filter saved on an individual chart that applies to that chart alone. |
| **G2** Column ID | A saved identifier that lets a chart’s visualization settings refer to a specific column of the query’s result. |
| **G3** Computed-column filter | A filter on a value calculated by a chart query, such as a sum. |
| **G4** Data page | The newer saved page format that holds charts, maps, text, filters, and other content. |
| **G5** Dry run | An offline preview that checks saved dashboard configurations and writes a conversion report. The proposed pages stay in memory. |
| **G6** Gadget | A data page<sup> G4</sup> block that displays content such as a chart, map, embedded page, or typed table<sup> G10</sup>. |
| **G7** Page filter | A control on a data page<sup> G4</sup> that can filter several charts using the selected dataset field. |
| **G8** Result column | A column that a chart query produces. A chart can draw its values or a filter can use them to select rows. |
| **G9** Source field | A field in a dataset that supplies data to a chart query. |
| **G10** Typed table | A table whose cells come from values saved with the page. |

</small>
