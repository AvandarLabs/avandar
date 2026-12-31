# How page filters work

A filter under a data page's title changes every block that has the field, and
every other block says that it did not change. This walkthrough follows the
change from the page document to the sentence under a block.

## The shape of it

Two pure functions decide everything.

| Question | Answered by |
| --- | --- |
| Which filters does this block follow, and why not the others? | `BlockFilterScope.get` |
| What SQL does a block run with those filters? | `applyFiltersToSql` |

Both live in `shared/models/DataPage/filters/`, which imports no browser code, no
React and nothing from `src`. A block calls both. The bar asks
`BlockFilterScope` how many blocks do not follow a filter. The DuckDB tests run
`applyFiltersToSql` only, in Node.

## The filters are part of the document

A page filter and a block's own filter are document data, so undo, redo and
saving cover them. Two modules keep the meaning of what is stored:

- `DataPageFilters` makes a filter for a field and changes its kind. A filter
  follows only the dataset it was chosen from. Another dataset with a field of
  the same name is offered, never assumed.
- `FilterChoices` says what is chosen. A filter that keeps every row is left out,
  so "All", blank text and a date that does not exist are all "not in use".

## Filtering source rows

`applyFiltersToSql` puts a filtered copy of each dataset in front of the block's
query, as a shared table expression with the dataset's name. The query itself is
not rewritten. Grouping, joins and subqueries therefore read filtered rows, and
a county filter changes "cases by month" even though county is not in its
result.

Some queries cannot take a filtered copy: ones where DuckDB would reject the
copy or read past it, ones with several statements, ones our parser cannot read,
and ones that define an expression with a dataset's own name. For those the
filter is applied to the result, but only when the field is one of the result's
columns. Otherwise the block says it could not follow. `GadgetSql.canFilterSourceRows`
makes this call for both functions, so what a block says and what it runs cannot
disagree.

Values are compared the way the value list shows them. Text is trimmed on both
sides. Very large whole numbers are matched by their exact text, because a
floating point number cannot tell neighbors apart. Decimals are matched as
numbers, because the list shows `12.5` where the column holds `12.500`.

## Never an old number under a new name

A block keeps what is on screen together with the block and filters it was loaded
with. The drawing, the automatic title, and the filter line's sentences and
values come from that pair. The typed title and the settings come from the block
as it is now. A block's sentences name Kern only once Kern's numbers are there.
A block's own filter chip is worded the same way, from the choices of what is on
screen, also while the fields are still being read. The ticks in its list and its
clear button answer at once. A result that is not already on screen, such as one
another block just loaded with the same query, is not drawn while the block's
fields are being read: the block shows that it is loading.

Loads are keyed on what changes the result (the field and the choice), so
renaming a filter does not load anything. A result on screen is not loaded again
on its own, and a failed load is loaded again by whoever next asks for it.

## A page that cannot be edited

Without `onChange`, a block offers no settings, no setup card and no buttons in
its filter line, and the editor refuses changes to the document. The sentences
stay.

## What the author sees

`PageFilterBar` reads and writes the page. `FilterBar` takes plain values and has
no editor import. Adding a filter is two steps in one popover: choose a field,
then choose values. The page's filters, and each block's own, have at most one
filter for a field: picking a field that has one opens its chip instead. The bar
sticks to the top, and publishes its height so that a
block scrolled into view is not hidden under it.

A block says what it did:

| Case | Line |
| --- | --- |
| It follows | The period or value line names the choice. A period of single days stands for a date filter on its own field |
| Its data has no such field | "Not filtered by County. This data has no County." |
| Another dataset has a field of that name | "isn't linked yet", with "Filter this too" unless another filter in the same list already has the field |
| It opted out | "It is turned off for this block.", with "Turn on" |
| It only has totals, or it is a map | A sentence for each |
| Nothing is left | "Nothing for Alpine.", with a button that clears |

"Edit chart" and "Edit number" have a "Filters" section: a "Follow page filters"
switch for all of the page's filters, one switch for each, and filters for this
block only.

## The fields that filters read

`getFilterPublishFields` returns the fields that filters read, with the filters
and blocks behind each. It counts filters that are at "All", and lists a field
whether or not a block's query returns it.

## Where to look

| Area | Files |
| --- | --- |
| Rules | `shared/models/DataPage/filters/` |
| Bar, editors, block settings | `src/views/DataPageView/page/filters/` |
| What a block says | `src/views/DataPageView/gadgets/GadgetFrame/` |
| Loading with filters | `src/views/DataPageView/gadgets/data/` |
| The whole flow | `tests/e2e/data-page-filters.spec.ts`, `tests/e2e/data-page-filter-layout.spec.ts` |

## Smaller changes on the way

- The slash menu puts an exact name first, so "/number" adds a number.
- A map block in a workspace without maps says so and links to Maps.
- The text helpers that value lists and filters share moved to
  `packages/shared/utils/src/sql/`.
