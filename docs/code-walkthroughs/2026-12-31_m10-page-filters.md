# How page filters work

<small>Prepared December 31, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>240</td><td>Insertions (+)</td><td>17,315</td></tr>
> <tr><td>Added</td><td>165</td><td>Deletions (-)</td><td>424</td></tr>
> <tr><td>Deleted</td><td>3</td><td>Net change</td><td>+16,891</td></tr>
> </table>

</small>

## 1. Purpose

A data page can show overall cases in a number and monthly cases in a chart. Changing both to Orange previously meant editing each block. A single page filter now selects Orange for the blocks that can follow it and tells the author why other blocks kept their data.

This change:

- Stores page and block filter choices in the editor's document (§4).
- Applies filters before grouping when the query permits it and explains each skipped choice (§5).
- Keeps a block's visible data together with the labels that describe it while a new result loads (§6).
- Keeps keyboard choices tied to their values as search results move (§7).
- Makes charts, numbers, maps and their filters read-only when the editor locks a page (§8).
- Adds the page filter controls and block explanations, improves slash command order, and links the map setup card to Maps (§9).

The decisions below record the design at the time each choice was made. The numbered sections describe the behavior implemented in this change.

## Decisions made for you

Made during planning and building so that work could continue. The owner has not
confirmed them.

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

### PX34. Rows where the filtered field is empty (2026-12-26)

**Question.** Some rows have no county. Can a filter choose them?

**Chosen.** No, as today. They are counted while nothing is chosen, and any
choice leaves them out.

**Why.** Choosing "no value" would need a change to the page format, which is
fixed for all later milestones.

| Also considered | Why not |
| --- | --- |
| "(No value)" can be chosen | Changes the page format for a rare need |

**Recommendation followed:** yes.

**Affects.** Choosing every county one by one gives a smaller total than
choosing none.

**To change it.** A new version of the page format, so not cheap. Nothing today
depends on it.

### PX35. What a new filter on text allows at first (2026-12-26)

**Question.** Does a new filter on a text field start with one value or several?

**Chosen.** Several. The author can change it to one.

**Why.** It is how the prototype works, and one value can still be chosen in a
list that allows several.

| Also considered | Why not |
| --- | --- |
| One value | Comparing two counties would need a visit to the settings |

**Recommendation followed:** yes.

**Affects.** Readers tick boxes and close the list themselves.

**To change it.** One default. Existing filters keep their setting.

### PX42. Keeping the filters in reach while reading (2026-12-26)

**Question.** The design wants the filter chips "always in reach" on a phone.
How?

**Chosen.** The bar sticks to the top while scrolling, on every screen and in
the editor too. Chips wrap onto the next line. On a phone at most two lines stay
visible, with the filters in use first, and one more chip, such as "3 more",
opens the rest. A link to a chart scrolls so that the bar does not cover it.

**Why.** The approved prototype does this: the bar sticks in every view and
wraps. The design also says that nothing scrolls sideways on a phone, and a chip
outside the screen is easily missed, above all one that is in use. On a computer
the bar is also the only place that says what the page shows.

| Also considered | Why not |
| --- | --- |
| One line that scrolls sideways, only on phones (recommended) | Goes against "nothing scrolls sideways" and hides filters in use |
| A "Filters" button at the bottom that opens a sheet | Hides what the page is showing |

**Recommendation followed:** no, for the reasons above.

**Affects.** Two lines take about 90 pixels of a phone screen. A page without
filters has no bar.

**To change it.** Style rules in one component.

### PX121. Charts, numbers and maps on a page that is read only (2026-12-30)

**Question.** A page is read only when a newer version of the app made it, or
when someone else saved it first. Its text cannot be changed then. But the
title, the settings and the setup of a chart, number or map still can. None of
that is saved, so it is lost. Where is this repaired, and where is it checked
after such a save conflict?

**Chosen.** **The repair is part of M10 (page filters). The check after a save
conflict is part of M14, and the fault counts as repaired only when that check
passes.** On a page that is read only: **(1)** a chart, number or map has no
title field, no "Edit" button and no setup card. One that was never set up keeps
its place and shows only its name. The reason why data is missing stays, and so
does "Try again". **(2)** Filters show what is chosen and cannot be changed:
there is nothing to add, turn on or clear. **(3)** The page itself refuses every
change. So an answer that arrives late, or a control that a later milestone
adds, cannot change it either. A page that can be edited works as before.

**Why.** M10 is built on these blocks, changes the same part of the code, and
adds more ways to change a page: filters above it and on each block. They would
have the same fault. The repair does not need M08, because the page already
knows whether it is read only, and M08 makes that true after a conflict as well.
M14 is the first milestone that holds both M08 and M10. After a conflict the
author's version is kept as it was at that moment, so whatever they change later
would be missing from their copy. That has to be tested, not assumed.

| Also considered | Why not |
| --- | --- |
| In M08 (recommended) | M08 holds no chart, number or map that can be changed. There is nothing to repair there, and nothing to test |
| In M13, the first milestone with both | M13 is about templates and page setup, and it does not hold the page filters. They would get the same fault, and it would be repaired twice |
| In M07 | Such a page opens only at a development address there, so nobody can meet the fault. M09, M10 and M13 would have to wait for the change |
| Repair and check both in M14 | M10 would first build its filters with the fault |
| Let people try filters on a read-only page, without saving them | It needs a second place to keep choices. Readers get that in M14, on the page made for reading |

**Recommendation followed:** no. M08 cannot hold the repair. The date, before
the first test with people, stays.

**Affects.** M10 gets a small change more, about 50 lines by estimate, and M14
one more browser test. M09, M11 and M13 follow the same rule for their own
controls. Until M10 the fault stays, and the pull request of M07 says so.

**To change it.** The repair can be made at any time as a change of its own on
top of M07. Nothing that is stored depends on it.

### PX122. What a block shows while a new result loads (2026-12-30)

**Question.** When the data behind a block changes, its old drawing stays until
the new result arrives. It is faded, so that the page does not jump. But the
label changes at once. A number can say "Total deaths 1,200" for a while, where
1,200 is the number of cases. When is this repaired?

**Chosen.** **In M10, and M10 is not done without it.** While a new result
loads, the old drawing keeps everything that describes it: the title that the
app wrote, the unit, the period, the names of the filters and the display
settings. It is faded and marked as loading, as now. All of it changes together
when the new result is there. A title that the author typed is theirs and shows
at once, and so does every choice in the settings and in the filters. If loading
fails, the block says so and shows no old number. A newly chosen map opens only
after the app has checked that this person may see it.

**Why.** Until M10 only an author can meet this, after changing the settings of
a block. With filters, every reader would. M10 writes the chosen value under the
title, so a block would say "Kern" over the numbers of all counties each time
someone picks a county. A faded number can still be read and copied, and a slow
query leaves it there for a long time. The approved design already has the rule
for answers that come from a server: "the old numbers stay, faded, under their
old description until the new ones arrive." M10 changes the same part of the
code.

| Also considered | Why not |
| --- | --- |
| No date (recommended) | With filters, readers would meet it too, and the five people in the test would see numbers under a wrong name |
| Right after the first run, before the test with people | The same files would be opened twice, and the filters would be built on the fault first |
| Show nothing while a new result loads | The numbers would disappear from the page at every choice. The approved design keeps them |
| Repair it in M07 | Filters arrive in M10, and the old result has to be kept together with its filters. It would be built twice |

**Recommendation followed:** in part. M10 is the moment that the remark names,
but there it is required and not left open.

**Affects.** M10 gets a small change more, in files that it changes anyway. It
was planned slightly above its size already. Published pages and the PDF use the
same part and need no change of their own.

**To change it.** Take it out of M10 and make it a change of its own before the
first test with people.

### PX135. Choosing a filter value while its search is still running (2026-12-31)

**Question.** The list of a filter's values has a search box. After typing, the
values of the earlier search stay in the list until the new ones are there,
which takes at least 0.3 seconds. Someone who types "Kern" and at once presses
the down arrow and Enter chooses the first value of the old list, for example
Alameda. The page then starts with Alameda. The filter and the numbers say so,
but nothing warns, and once pages can be published, this can be published too.
Is it repaired in M10, or later?

**Chosen.** **It is repaired in M10, before its pull request opens, with one
small change.** Two rules hold for every list of values, of a page filter and of
a block's own filter. **First:** the list shows only values that contain what is
typed in the search box, also while the answer to that search is still on its
way. **Second:** Enter and Space choose the value that is marked, also when the
list changes at that moment. If the marked value is no longer in the list,
nothing is chosen. If this cannot be done in about 30 changed lines, M10 goes on
without it, and M14 repairs it before readers get these lists.

**Why.** Typing a few letters, the arrow and Enter is the quickest way to choose
a value, and the slower the data, the longer the old list stays. The wrong value
looks like a normal choice, so an author can miss it, and readers would start
with it. The list is new in M10, its pull request is not open yet, and the
repair is a few lines in two files. Later it would be a change of its own, in
files that M14 changes too. There is also a second case with the same result:
when the search box is emptied and the full list arrives between the arrow and
Enter, Kern is marked and another value is chosen.

| Also considered | Why not |
| --- | --- |
| Leave it for the repairs before the first test with people (recommended) | Nobody could meet it before then, that is true. But the list is built and tested now, and the later milestones build on it. The same few lines would then need a change, a review and a test run of their own |
| Repair it in M14, together with two other faults of these lists | A good second choice, because M14 gives the same lists to readers, and it is the way out if the repair grows. But M14 is already larger than planned, and M10 would go to its review with a known fault in the main thing it does |
| Let Enter do nothing until the answer is there | The old values would still stand there as if they were the result, and Enter would seem broken. A value that is typed out and already in the list could not be chosen either |
| Empty the list while a search is running | The list would disappear and come back while someone types. It stays on purpose, and the values that fit can stay |
| Search without the short pause after typing | The answer still takes time, so the fault would stay, and each letter would start a query |

**Recommendation followed:** no. The remark that nobody can meet it in
production before the test is right, but the repair costs least now.

**Affects.** The value lists of page filters and of a block's own filter, for
one value and for several. While a search runs, the list is shorter than before.
Nothing changes in saved pages, in the numbers or in the text on the screen.

**To change it.** Take the change out before the pull request opens, and make it
a change of its own before the first test with people. Nothing else depends on
it.

**Changed by PX136.** The repair came out at 38 changed lines, and it stays in
M10.

### PX136. The size of the repair from PX135 (2026-12-31)

**Question.** PX135 allowed the repair of the value list in M10 if it needs
about 30 changed lines. It was finished with 28. The project's code rules then
asked for a part of it to stand in a function of its own, and with that it is
38. Does it stay in M10, or does it move to M14, as PX135 says for a larger
repair?

**Chosen.** **It stays in M10.** The 38 lines are accepted, and lines that only
the code rules ask for do not count against the limit. The two rules of PX135
stay as they are. If the check of the repair shows that one of the rules does
not hold, a small correction in the same two files is fine. Only if that is not
enough is the whole repair taken out. M10's pull request then opens without it,
and M14 repairs the list before readers get it. Anything smaller is noted as its
own task and does not hold up M10.

**Why.** The limit was there so that a small repair does not turn into a new
design. That did not happen: it is the design that PX135 describes, in the two
files it names. The 10 extra lines are the frame of the new function, and the
code inside it was moved without a change. Moving a finished repair to M14 would
mean writing and checking the same lines a second time.

| Also considered | Why not |
| --- | --- |
| Take it out, open the pull request without it, and repair the list in M14 | The fault would be back in M10, and the same lines would have to be written and checked again in a milestone that is already larger than planned |
| Make it smaller until it fits into 30 lines | The code would have to break the project's own rules or lose the comments that explain it. The number was a guard, not a goal |
| Keep it whatever the check finds | The reason for the repair is that a wrong value is never saved. If it does not do that, M10 should not carry it |

**Recommendation followed:** yes. Added: what happens if the check finds
something.

**Affects.** Only the size of the repair. What people see is as PX135 describes
it.

**To change it.** As for PX135: take the change out before the pull request
opens, and make it a change of its own before the first test with people.

## 2. Background technical context

```text
shared/models/DataPage/
├── DataPageDocument/
├── filters/                           (new)
└── gadgets/
    ├── GadgetDescriptors/
    └── GadgetSql/                     (changed)
src/views/DataPageView/
├── editor/                            (changed)
├── gadgets/
│   ├── GadgetFrame/                   (changed)
│   └── data/                          (changed)
└── page/filters/                      (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `DataPageDocument` | The saved page document, including its content, page filters and block settings. `DataPageEditorAdapter` converts it to and from the editor document. |
| `filters` | Shared functions that turn saved choices into tests, decide which fields a block follows, and add those tests to SQL. |
| `GadgetDescriptors` | Opens saved chart, number and map blocks through a common interface that tells the caller what sources the block uses, what query or map to load, and whether its settings are ready. |
| `GadgetSql` | Helpers for a gadget's SQL query, including whether its source rows<sup> G3</sup> can be filtered before the query runs. |
| `editor` | The page editor supplies undo history and enforces read-only mode. In `DevDataPageView`, `createBrowserDataPageStore` saves the page in the browser for that workspace. |
| `GadgetFrame` | The common display around a chart, number or map. It presents the result, its title, filter choices and explanations. |
| `data` | The block data loader prepares SQL and calls `runStructuredQueryWithMetadata` to execute it in DuckDB and return the rows and column information. |
| `page/filters` | The page and block controls share value pickers and choice handling. When a chart needs to filter its result, the handler uses `bindChartColumns` to match the chart's saved columns to the current unfiltered result columns<sup> G2</sup>. |

</small>

## 3. Shape of the solution

The page bar edits the document. Each block reads its own settings and the page's filters, decides which choices reach its fields, and pairs the result with that set of choices. The page bar announces how many blocks skip a choice. That count uses the source fields already read and omits charts whose eligibility still depends on an unfiltered result. The value picker and read-only guard protect different paths into the same document.

```mermaid
flowchart TD
  A["Page filter bar and block filter controls"]
  B["Editor document stores each filter's starting choice"]
  C["Each block matches active choices to its data fields"]
  D["DuckDB executes the block query with applied choices"]
  E["Block shows results and explains applied or skipped choices"]
  A -->|"write a choice"| B
  B -->|"read page and block filters"| C
  C -->|"pass applied tests"| D
  C -->|"pass skipped reasons"| E
  D -->|"return rows for the same choices"| E
```
> *Each block matches active filter choices to its fields. The query uses applicable choices to narrow rows, and the block explains applied and skipped choices.*

## 4. The editor stores what each filter starts with

When an author takes one page from all counties to Orange, the editor saves Orange with the filter and uses it as the choice on the next load.

### 4.1 Choosing a field creates one filter in its list

The field picker lists columns from the datasets used by eligible blocks. Each row identifies its dataset, so two columns named `county` are distinct choices. The controls use `DataPageFilters.findByTarget` to find and open an existing filter when the selected dataset and column are already represented in that list. A new date or timestamp filter starts with a date range. Text with more than 500 distinct values starts with text search. Other new fields default to several values, with an option to choose one where that mode is offered.

> *The field picker places the dataset name above its available fields so the author can distinguish same-named columns.*

> *The county filter starts at Several values. The author can switch the same filter to One value or Text.*

The author can remove the filter at any time, including while its chip reads **All**. Within a filter that remains in the list, choosing or clearing a value changes the starting choice.

```mermaid
stateDiagram-v2
  state "No filter on<br/>the chosen field" as Absent
  state "Filter saved, starts at All" as Added
  state "Filter removed<br/>from the list" as Removed
  Absent --> Added: Choose a field
  Added --> Removed: Remove the filter at All or with a choice
```
> *Removing a filter removes its chip and its saved settings.*

```mermaid
stateDiagram-v2
  state "Saved filter starts at All" as All
  state "Filter has a saved choice" as Chosen
  state "Filter has a<br/>different saved choice" as Changed
  state "Saved filter returns to All" as Cleared
  All --> Chosen: Choose values or enter valid text or a date bound
  Chosen --> Changed: Change the saved choice
  Chosen --> Cleared: Clear the choice
  Changed --> Cleared: Clear the changed choice
```
> *A clear keeps the same filter in the list. Undo and redo restore document changes, including adding another field to an existing filter.*

### 4.2 The page and its blocks share the same choice rules

The document format already has page-level `filters`, a gadget's optional `ownFilters` and `pageFilters`, and room for future `fieldLinks`. Each filter stores an ID, a label, explicit field targets, and a starting choice for its mode. A page created without filters has an empty page list and can omit the block settings for filters. The editor writes page filter choices through `PageFilterChanges` and block choices through the gadget's document update. The transaction history covers these writes. In the development route the document is saved in browser storage for the workspace [1].

On load, `FilterChoices` turns each saved nonempty choice into a condition keyed by the filter ID, such as a county filter matching Orange. For a values filter it trims saved values and discards empty ones. Blank contains text and a range with no valid boundary produce no active test. Those choices display as **All**, and rows with empty fields can contribute to an unfiltered result. The block's own filter definition still exists at **All**, which matters when resolving a page filter on the same field.

## 5. Each block decides where a page filter can reach its query

The cases chart can use Orange even when its result contains just dates and totals. The cases dataset has a county field, so the filter can act on the rows before the chart groups them.

### 5.1 How a county choice reaches the query

The compiler preserves the stored block query. It prepares a filtered source under each matching dataset's name whenever the query can see it. A query without that option can take an outer filter on the last statement's output if that output exposes the right column.

```mermaid
flowchart TD
  A["The block has an active filter"]
  B{"Does the query accept a filtered copy of its data source?"}
  C["Filter source rows before the block query runs"]
  D{"Can the block match the field to its query output?"}
  E["Filter the rows of the last statement's result"]
  F["Explain that the block only has totals"]
  A --> B
  B -->|Yes| C
  B -->|No| D
  D -->|Yes| E
  D -->|No| F
```
> *A filter can reach a field before grouping even when the grouped result has no column for that field. The diagram assumes the block uses the selected dataset and follows the filter.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Yes** | The condition in the preceding decision box holds for this block's query. |
> | **No** | The condition in the preceding decision box fails for this block's query. |

#### Step 1. `useBlockFilterScope`

The hook reads the block's source fields when an active choice needs them. If a ready chart must filter its result, `ChartResultMatch` first matches a copy of its saved columns to its current unfiltered result. An older result kept on screen while the query loads cannot supply the column names for the new filter. The hook passes the matched copy to `BlockFilterScope.get`; the copy is temporary.

#### Step 2. `BlockFilterScope.get`

For a dataset filter, the scope function compares the dataset and field named by each target with the fields this block can filter. A same-named field on another dataset can produce an unlinked-field reason. In the editor, **Filter this too** adds the matching fields from that dataset that no other filter in the same list already targets. The value picker can then read the added targets. One overlapping target on the block's own filter prevents the page filter from applying to that block, including while the own filter is **All**. The function checks an author's opt-out after those conditions, so **Turn on** appears where following the filter is possible. Each matched target produces one applied test and each skipped active filter gets one reason [2].

> *The number identifies its own dataset and offers to add that dataset's county field to the page filter.*

#### Step 3. `applyFiltersToSql`

**File: `shared/models/DataPage/filters/applyFiltersToSql/applyFiltersToSql.ts`**

```typescript {8-13}
export function applyFiltersToSql(
  options: Readonly<{
    sql: string;
    ...
  }>,
): FilteredSql {
  const { sql, filters, fields, resultColumns = [] } = options;
  if (filters.length === 0) {
    return { status: "applied", sql };
  }
  return GadgetSql.canFilterSourceRows(sql)
    ? _filterSourceRows({ sql, filters, fields })
    : _filterResult({ sql, filters, resultColumns });
}
```

With no applicable filters, the compiler returns the original SQL. The chart and number descriptors check whether source rows<sup> G3</sup> can be filtered before returning the eligible source fields. The source branch adds a common table expression using each filtered dataset's ID as its SQL table name. Existing groups, joins and subqueries can read the narrowed source. The fallback wraps only the final statement and retains any earlier statements. It is used for queries such as those containing multiple statements, schema-qualified table references, a parenthesized leading `WITH`, or a common table expression with the same SQL name as a dataset. The fallback also handles queries the parser cannot read. If the compiler cannot reach any target it received for a filter ID, it reports that ID in `cannot`. In the fallback, it uses the column names the live loader passes from the block's scope. The live loader logs a `cannot` result and returns a load error [3].

For example, when a chart using the selected county field must filter its final result and exposes `county` alongside `n`, the compiler wraps that statement in an outer query and applies the county condition there. A result containing only `n` has no county to match, so the block explains that it only has totals. A number in the same fallback can use a source field only when it matches the number's configured value column [2][3].

#### Step 4. `createLiveGadgetDataSource`

The live loader executes prepared SQL and hands the resulting rows to the block. In the repository's four-row cases fixture, Alameda contributes 2 and 3 cases and Orange contributes 4 and 6. Selecting Orange keeps rows with 4 and 6 before grouping. The number goes from 15 to 10 and a monthly chart uses 4 for January and 6 for February. The result therefore reflects the chosen source rows<sup> G3</sup> even though its monthly output has no county column [3].

### 5.2 The filter matches the values shown in its picker to source rows

Value choices compare the trimmed text used by the picker. That keeps **Kern** equivalent to a stored county with surrounding spaces. For eligible types, the comparison also tries to read both sides as a double or timestamp. This lets **12.5** match a decimal stored as **12.500**. Text and wide integer columns use only exact trimmed text for value choices, which preserves adjacent large integers a double might conflate. Text search escapes literal percent and underscore, and the date range includes the whole last selected calendar day. Active filter choices exclude null rows. Clearing the choice removes the predicate [3].

### 5.3 A later publisher can ask which filter fields it needs

`getFilterPublishFields` runs the same filter eligibility rules with stand-in choices, including filters that currently show **All**. For each field actually followed by a block it returns the target, filter IDs and block IDs. For a chart whose query must filter its final result, the caller must first match its saved columns to the current unfiltered result before calling it. The helper is present in this branch and the publishing integration belongs to M16.

## 6. A block changes its data and automatic description together

A slow Orange query leaves the previous total on screen temporarily. AVA-1089 addresses the interval in which the visible drawing still belongs to the earlier request.

### 6.1 A refresh preserves the old drawing under its old description

#### The Problem

During a query change, a cached number or chart could appear with a title or chart settings derived from the new request. Even faded, an old total labelled as the new statistic can be read and copied.

#### The Solution

`useGadgetResult` keys the load by data provider, signed-in user, block request and the applied `target` and `test` pairs. A filter rename therefore requires no new query. `useShownLoad` remembers the block settings and choices that produced the drawing. The series, axes, units, period, automatic title<sup> G1</sup> and filter descriptions remain attached to those displayed rows. During filter field lookup or a refresh, it also holds back a cached result that this block has yet to draw [4].

| Controls and typed title | Drawing and description |
| --- | --- |
| The controls and author-typed title show the current edits. The value picker and clear action use the current choice. | The drawing uses the settings and choices associated with its displayed rows. Its own filter chip continues to name that choice while a new result loads. |

```mermaid
stateDiagram-v2
  state "No drawing on screen" as Blank
  state "Current drawing with current description" as Ready
  state "Faded old drawing with old description" as Refresh
  state "No data for current choices" as Empty
  state "Error replaces previous drawing" as Failed
  [*] --> Blank
  Blank --> Ready: First result has rows
  Blank --> Empty: First result has no rows
  Blank --> Failed: First request fails
  Ready --> Refresh: Change requires new data
  Refresh --> Ready: Latest result has rows
  Refresh --> Empty: Latest result has no rows
  Refresh --> Failed: Latest request fails
  Empty --> Ready: New result has data
  Empty --> Failed: New request fails
  Failed --> Blank: Retry starts
```
> *A refresh can replace the old drawing and its labels with new data, an empty state or an error.*

> *After the Kern result arrived, the block named Kern beside its new total of 5,290.*

> *The page bar already shows Kern. While the query runs, the faded total still represents all counties.*

If the next load fails, the block removes the old number and can offer **Try again**. Successful results can be shared by currently mounted readers of the same query. A failed load becomes stale so another reader can retry. Maps use the same load state, and a newly chosen map waits for its own availability check before it opens [4].

> *When the new query fails, the old total disappears. Try again is available from the failure message.*

## 7. Keyboard selection follows a value when the list changes

The page and block popovers use the same value editor. A slow search creates two separate timing problems that the list and the keyboard handler solve together.

> *The picker lists values under its search box and lets the author select several. The settings button is below the list.*

### 7.1 The list responds to typing before the request settles

#### The Problem

Typing Kern and pressing Down and Enter could select an old first result such as Alameda. Even an already marked Kern could lose its position when the full list returned.

#### The Solution

`useValueList` debounces requests by 300 ms. During the pause and the pending request it narrows the existing values by the current search text. Once the matching server response arrives, it displays that answer, whose text comparison can differ from JavaScript's. The regression for **İstanbul** checks this distinction [5].

`ValueListEditor` keys options by their values and updates the combobox's selected row index in a layout effect from the marked DOM row. When clearing the search moves Kern from the first row to the second, Enter or Space still chooses Kern. If the marked row disappears, the selected index becomes empty and the key submits nothing. The tests send the key while options change, before queued timers can adjust the index [5].

```mermaid
stateDiagram-v2
  state "Value list has no keyboard mark" as Initial
  state "One visible value is keyboard marked" as Marked
  state "Same value stays marked at its current row" as Retained
  state "No value is marked after the list changes" as Cleared
  Initial --> Marked: Press an arrow key<br/>to mark a value
  Marked --> Retained: Updated rows still include the marked value
  Marked --> Cleared: Updated rows drop the marked value
```
> *Both the immediate search and the later answer can change which rows are visible. Enter or Space submits the marked value if it remains visible.*

> *Typing Kern narrows the visible list immediately. The arrow key marks Kern while the new search is still loading.*

## 8. The editor stops changing a read-only page

The current development route can open a document stored by a newer application version. The editor already knows whether that page can be edited, and the M10 controls now follow that state.

### 8.1 Read-only charts, numbers and maps hide editing controls, and the page rejects edits

#### The Problem

A read-only page could protect text while still inviting changes to a gadget's title, settings or setup. Those edits could disappear because saving was disabled.

#### The Solution

`WidgetHostContent` withholds the gadget update callback when the session is read-only. Without it, `EditorGadget` also omits its filter edit callbacks. Configured blocks keep their title and data, and an unconfigured gadget keeps its place and name. Supported error and retry controls remain available for retrieving data. The page filter bar and own chips show their choices without opening a picker, and the block's filter explanations omit editing actions [6].

The `DataPageReadOnly` ProseMirror plugin rejects document-changing transactions in read-only mode, including a delayed widget callback. It permits the temporary slash-menu transaction needed to remove the unfinished add line. The regression checks the controls and attempts a direct document change [6].

```mermaid
stateDiagram-v2
  state "Open a page stored<br/>in this browser" as Open
  state "Editor shows the page with editing controls" as Editable
  state "Editor shows the newer page without editing controls" as ReadOnly
  state "Notice opens without a page editor" as Unreadable
  state "Editor rejects a document change" as Reject
  state "Editor allows slash-menu cleanup" as Cleanup
  Open --> Editable: Document opens in the supported format
  Open --> ReadOnly: Newer document can be previewed
  Open --> Unreadable: Newer document has no readable preview
  ReadOnly --> Reject: A regular transaction would change the document
  ReadOnly --> Cleanup: A temporary transaction removes the add line
```
> *The development route can open a readable preview of a newer document. The transaction guard also catches edits that did not come from a visible control.*

The save-conflict test belongs to M14 when the workspace saving flow and this editor are available together [6].

> *The newer-format page shows its saved Kern choice without the add and clear controls.*

> *While the read-only number loads, it retains the page filter explanation and shows its own choice as a static chip. The title is plain text and there is no Edit number button.*

## 9. Interface changes

The filter bar is directly under the title. Once it contains filters, it remains in reach while scrolling and wraps onto additional rows. The editor exposes **Add page filter** once a block supplies a dataset. The field list shows dataset names, then opens the values for the chosen field. **Clear filters** restores **All** across page filters and leaves the chips available. The bar measures its height so that focus or a scroll to a block can leave that block below the bar. The shared bar has optional active-first overflow, which the current editor does not request [7].

> *The bar names the chosen value beside the field name. The author can clear that choice on its chip or clear all page choices together.*

> *On the narrow editor, the county, month, cases and deaths chips wrap. The bar stays above the block as the editor scrolls, with its bottom border visible.*

The chart and number settings expose **Follow page filters**, an individual switch for each page filter and the controls for a filter local to that block. When the page has a filter, a chart or number whose query divides by a total can show a warning that filtering changes what the shares are part of. Beneath each result the app can describe the active date or values, an unlinked field, an opted-out filter, missing data fields, a totals-only result or a map's lack of filter support. An empty result can say **Nothing for Alpine** and offer to clear the choice. Alpine is available to the picker once a dataset containing it is explicitly linked, even if the cases dataset has none [7].

> *The settings can change all page filters together or change the county filter individually. Only for this block adds a filter local to the block.*

> *The Share of cases chart warns that its denominator is the total over the rows left after filtering.*

> *After the author turns off the county filter for this block, the block explains why and offers to follow it again.*

> *A number's own county filter shows Alameda and the explanation beneath it identifies why this block skips the page's county filter.*

> *Clear county removes the page's county choice, so every block following that filter can use all its counties again.*

Two independent editor changes ship with the filters. Typing `/number` places the exact **Number** option first [7].

> *The exact match is selected, so Enter inserts a number block.*

In an editable map setup with no workspace maps, the card says **You don't have any maps yet.** and offers **Make a map** [7].

> *The setup card links to Maps when there is no saved map to select.*

## 10. Scope boundaries

- **M12 conversion.** Preserving the same-name targets in older dashboards and reporting changed numbers when old page and block filters overlap belong to the conversion work.
- **M14 reader and phone view.** Changing a block's own filter while reading, the phone reader's limited chip display, and validation of the read-only repair after a save conflict belong to this later slice. The current editor stores starting choices, and its read-only mode displays those choices statically.
- **M16 publishing.** Shared field inventory exists in this branch. Using it to publish the fields necessary for filters belongs to the later publishing integration.
- **M20, M24 and M27.** Click-to-filter, general field linking and live map filtering, and filter choices in URLs belong to their respective milestones. M10 can add same-named dataset targets explicitly using **Filter this too**.
- **Branch base.** The comparison is against the first gadget editor. Canvas placement, workspace persistence and pictures are separate milestones. Planning edits carried by the branch do not add runtime behavior.

## 11. Open questions

There are no open questions for the reviewer.

## 12. Sources

[1] `src/views/DataPageView/DevDataPageView.tsx`, `src/views/DataPageView/page/filters/PageFilterChanges.ts` and `src/views/DataPageView/__tests__/pageFiltersInEditor.integration.test.tsx`.

[2] `shared/models/DataPage/filters/BlockFilterScope/BlockFilterScope.ts`, `src/views/DataPageView/page/filters/useBlockFilterScope/useBlockFilterScope.ts` and `src/views/DataPageView/gadgets/GadgetFrame/LinkFilterButtons.tsx`.

[3] `shared/models/DataPage/filters/applyFiltersToSql/__tests__/applyFiltersToSql.test.ts`, `shared/models/DataPage/filters/makeFilterCondition/makeFilterCondition.ts`, `shared/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor.ts`, `shared/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor.ts`, `src/views/DataPageView/gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource.ts`, `src/models/DataPage/filters/__tests__/filteredResults.integration.executed.test.ts` and `tests/data/gadget-cases.csv`.

[4] `src/views/DataPageView/gadgets/GadgetFrame/useShownLoad.ts`, `src/views/DataPageView/gadgets/GadgetFrame/__tests__/GadgetFrame.pairing.test.tsx` and `src/views/DataPageView/__tests__/ownFilterChipWhileLoading.integration.test.tsx`.

[5] `src/views/DataPageView/page/filters/FilterEditors/useValueList.ts`, `src/views/DataPageView/page/filters/FilterEditors/ValueListEditor.tsx` and `src/views/DataPageView/page/filters/FilterBar/__tests__/FilterBar.valueKeys.test.tsx`.

[6] `src/views/DataPageView/widgets/WidgetHostContent.tsx`, `src/views/DataPageView/widgets/EditorGadget.tsx`, `src/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions.ts` and `src/views/DataPageView/__tests__/readOnlyPage.integration.test.tsx`.

[7] `tests/e2e/data-page-filters.spec.ts`, `tests/e2e/data-page-filter-layout.spec.ts`, `src/views/DataPageView/page/filters/PageFilterBar/PageFilterBar.tsx`, `src/views/DataPageView/editor/InsertItems/InsertItems.test.ts` and `src/views/DataPageView/gadgets/MapGadget/MapSetupCard/MapSetupCard.tsx`.

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. From a fresh checkout, use Node.js 24 and install the workspace dependencies from the repository root.

   ```sh
   pnpm install
   ```

2. Connect the worktree's `.env.development` to its running local stack. The standard seed data is enough, including on the shared `avandar` stack. Use the shared stack as-is for this branch. Leave its setup, services and configuration in place. See `docs/rules/local-supabase.md`.

3. A reset is optional and applies only when the worktree already points to a switched stack owned by this branch. If the `ava` command is missing, build it with `pnpm build:ava-cli`. Before any reset, check the current stack.

   ```sh
   ava supabase status
   ```

   Run the next command only if the first status line names this branch's own switched project. Skip it on the shared `avandar` stack.

   ```sh
   pnpm db:reset
   ```

4. If the frontend needs launching, check that port 5187 is free, then start Vite from the repository root.

   ```sh
   lsof -nP -iTCP:5187 -sTCP:LISTEN
   ```

   ```sh
   pnpm exec vite --host 127.0.0.1 --port 5187 --strictPort
   ```

5. Open `http://127.0.0.1:5187/signin` and sign in with the seed credentials in `seed/SeedData.ts`. Open `/avandar-labs` and visit **Data Sources**. Click **Add new dataset**, open **Upload**, and select `tests/data/gadget-cases.csv`. Wait for **Data preview**, then click **Save Dataset**. Use the same steps to import the second copy from the command below. Keep both datasets in the local workspace.

   ```sh
   cp tests/data/gadget-cases.csv /tmp/gadget-cases-second.csv
   ```

6. Open `/avandar-labs/page-editor-dev`. Click the empty line in **Page content**, type the command below, and press Enter. The matching **Number** option should lead the menu. In **From**, choose **gadget-cases.csv**, then choose the **Total cases** suggestion. The **Total cases** block should show 15.

   > /number

7. On another empty line in **Page content**, add a **Chart** with the command below. In **From**, choose **gadget-cases.csv**, then **cases by month**. Add a second **Number** using **gadget-cases-second.csv**. Both copies initially contain 15 cases.

   > /chart

8. Click **Add page filter** and choose **county** under **gadget-cases.csv**. In the county value list, choose **Orange** and close the popover. The first number should show 10, the monthly chart should use Orange rows, and the second number should still show 15 with an explanation that its county is unlinked.

9. Click **Filter this too** under the second number. It should move to 10. Click **Undo** in the page toolbar and confirm the second number goes back to 15. Click **Redo** and confirm that it returns to 10.

10. Click **Edit chart**, find **Filters**, and turn off **Follow county**. The chart should return to all counties and say the filter is turned off. Use **Turn on** under the chart and confirm that the chart follows the page again. Turn **Follow page filters** off and confirm that it affects the chart only. Turn it back on before the next check.

11. In the chart's **Filters** settings, click **Only for this block**, then choose **county** and leave it at **All**. The chart should show all rows and explain that it has its own filter. Choose **Alameda** on that chip. Its results should use Alameda while the page filter and both numbers stay on Orange. Close and reopen the browser page and check that the choices are restored.

12. Clear the chart's own county chip. Reopen it and wait for the full value list. Type the search text below, then press Down followed by Enter. Reset the chip to **All** and repeat with Space. A visible match can be chosen while the request is pending. A stale option that fails the current search must never be chosen. Clear the chart's own county selection before the remaining checks.

   > Ora

13. Add filters for the remaining fields and leave their choices at **All**. Narrow the viewport and scroll the page. Check that the bar stays within the page width, wraps, and remains reachable. For a deterministic check of the key press that lands during a result-list replacement, run the focused regression.

   ```sh
   pnpm exec vitest run src/views/DataPageView/page/filters/FilterBar/__tests__/FilterBar.valueKeys.test.tsx
   ```

14. While looking at the original number, switch its page filter from **Orange** to **Alameda**. Observe the number on a slow refresh. The filter popover should accept the choice at once and the block should change from 10 to 5 with its applied-filter text. In the old editor, changing a query could show the old number under the newly calculated title. The regression below holds a result long enough to check the displayed number, title, chart settings, and map together and includes the failure path.

   ```sh
   pnpm exec vitest run src/views/DataPageView/gadgets/GadgetFrame/__tests__/GadgetFrame.pairing.test.tsx
   ```

15. Run the read-only regression. Previously a read-only page could still show gadget editing controls even though their edits did not persist. The focused test checks that those affordances disappear and that attempts to modify the document leave it unchanged.

   ```sh
   pnpm exec vitest run src/views/DataPageView/__tests__/readOnlyPage.integration.test.tsx
   ```

16. Open the page's county chip, click **Filter settings**, and choose **Text**. Click **Back**, enter the text below in **Contains**, and verify that the number from **gadget-cases.csv** uses just Orange. Return to **Filter settings**, choose **One value**, and click **Back**. Choose **Orange**, reopen the chip and choose **Alameda**. Verify that the second choice replaces the first and the original number shows 5.

   > Ora

17. Open the page filter for **date** from **gadget-cases.csv**, or add it if needed. Enter the date below in both **From** and **Until**. Clear the page's county choice. The number from **gadget-cases.csv** should show 6 and the monthly chart should show only January 1's contribution.

   > 2020-01-01

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Automatic title | The title the app shows when the author leaves it blank. It comes from the saved chart or number question when available, or from the block type. |
| **G2** Result columns | The named columns returned by a block's query. A monthly total, for example, can return the month and number of cases. |
| **G3** Source rows | The dataset rows a block's query reads before the query groups or otherwise transforms them. |

</small>
