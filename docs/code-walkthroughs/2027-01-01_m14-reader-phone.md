# Reading a data page

<small>Prepared January 2, 2027</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>280</td><td>Insertions (+)</td><td>21,661</td></tr>
> <tr><td>Added</td><td>144</td><td>Deletions (-)</td><td>2,005</td></tr>
> <tr><td>Deleted</td><td>3</td><td>Net change</td><td>+19,656</td></tr>
> </table>

</small>

## 1. Purpose

An author writing a county report can arrange the charts and text on a data page. Before sharing it, they need to see how it reads, what will fit on a phone, and where a chart link will land. The same reading view has to open at a saved draft's address so the author can check the draft in its own tab.

This change:

- Draws a reading view from a draft while leaving the draft itself intact (§4).
- Adapts rows, canvas items and charts to the space the page has (§5).
- Gives authors **Edit**, **Reader** and **Phone** views of the draft they are working on (§6).
- Opens the saved draft at its view address for eligible editors and supports reading the edit address on a phone (§7).
- Keeps filters in reach, gives a linked chart a visible landing point, and uses a shared reload notice (§8).

## Decisions made for you

Made during planning and building so that work could continue. The owner has not
confirmed them.

### PX16. When columns stack in the editor (2026-12-26)

**Question.** A small window or an open chat panel can make the page narrow
while someone edits it. Do columns stack then, as they do for readers on a
phone?

**Chosen.** Yes. When the page itself is narrower than 600 pixels, columns stack
in the editor by the same rule as for readers, from one shared limit. The stored
widths never change because of it. The gaps cannot be dragged while columns are
stacked, and "Put beside" keeps working.

**Why.** The editor and the reader have to look the same, and columns squeezed
to 100 pixels cannot be worked on.

| Also considered | Why not |
| --- | --- |
| Never in the editor, only for readers | The editor would show a page no reader ever sees |

**Recommendation followed:** yes.

**Affects.** Someone with the chat panel open on a small laptop can see one
column while editing.

**To change it.** One shared number.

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

### PX41. Where the reading view can be seen before publishing exists (2026-12-26)

**Question.** Pages can be published only from M16 on. Where is the reading view
until then?

**Chosen.** At the page's normal view address, for people who can edit the page,
with the new editor switched on and a line that says it is a draft. Others see
"This page is not published yet". The view inside the editor exists as well.
Nobody who cannot edit the page receives any part of the draft, and people
without access to the page see the usual "not found". Without the flag nothing
changes.

**Why.** Links to one chart on a page are part of this milestone and need an
address to open. The spec lets editors preview a draft and nobody else.

| Also considered | Why not |
| --- | --- |
| Only as a view inside the editor | Links to a chart could not be tried |

**Recommendation followed:** yes.

**Affects.** The line says that only people who can edit the page see it.

**To change it.** M16 replaces this for everyone except editors.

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

### PX43. A column that readers would see empty (2026-12-26)

**Question.** A template adds spots to fill, and readers never see one that is
still empty. What happens to a column in which every spot is empty?

**Chosen.** Its neighbors widen to fill the row. A spot is a text with a hint, a
chart or other block that is not set up, or a picture not chosen yet. A plain
blank line is not a spot: a column that holds only blank lines keeps its place,
except on a phone. If spots were left out of a column and only blank lines
remain, it counts as empty.

**Why.** A gap in a published page looks like a mistake. The prototype does the
same.

| Also considered | Why not |
| --- | --- |
| The space stays blank | Looks as if something failed to load |

**Recommendation followed:** yes, and defined what counts as empty.

**Affects.** A half-filled row is wider for readers than in the editor. The
reading view shows it, and the publish screen says how many spots are left.

**To change it.** One rule in the function that prepares a page for readers.

### PX44. An odd number of big numbers on a phone (2026-12-26)

**Question.** On a phone, big numbers sit two by two. With three of them, how
wide is the last?

**Chosen.** The full width.

**Why.** Numbers are aligned to the reading start, so it looks as in the
prototype, and a long label has more room.

| Also considered | Why not |
| --- | --- |
| Half, with the other half blank | The same look, with less room for the label |

**Recommendation followed:** yes.

**Affects.** No line is drawn beside the last number.

**To change it.** One style rule.

### PX45. The phone view inside the editor (2026-12-26)

**Question.** The editor can show the page as on a phone. Can the page be edited
there?

**Chosen.** No. It is to look at, with "Back to editing". Filters can still be
tried there.

**Why.** On a phone everything is one column in a fixed order, so there is
nothing to arrange. Editing by touch is not part of this product.

| Also considered | Why not |
| --- | --- |
| Editing works in it too | A second way to edit, for a layout that cannot be changed |

**Recommendation followed:** yes.

**Affects.** Fixing a typo seen there takes one click back.

**To change it.** A larger change, since the editor would have to work in one
column.

### PX59. A heading with nothing under it (2026-12-26)

**Question.** The spec says that readers never see a heading with nothing under
it. Taken word for word, that also hides a closing line such as "Thank you", or
a heading alone in a column beside a chart. Which headings are left out?

**Chosen.** A heading is left out only when at least one empty spot was left out
under it and nothing else is there. "Under it" runs to the next heading of the
same or a larger size, and stays inside the column or box the heading is in. A
smaller heading that goes counts as left out for the larger one above it. Blank
lines do not count as something. A heading that never had anything under it
stays.

**Why.** The sentence in the spec is there for templates that were not filled
in, and the approved prototype reads it this way. A heading that disappears
without a word would be a surprise the author cannot explain.

| Also considered | Why not |
| --- | --- |
| Every heading with only blank lines under it | Hides words the author wrote on purpose |

**Recommendation followed:** yes, and defined how far "under it" reaches.

**Affects.** A heading the author typed over an unfilled spot is still hidden
from readers. The reading view shows that, and the publish screen counts
unfilled spots. Publishing and PDF use the same function.

**To change it.** One rule in the function that prepares a page for readers.

### PX60. Which big numbers sit side by side on a phone (2026-12-26)

**Question.** On a phone, big numbers sit two by two. Which ones form a pair?

**Chosen.** Numbers that follow each other within one row, in the order a phone
shows them: column by column, from top to bottom. That includes several numbers
in one column, such as three beside a chart. A chart or text between two numbers
ends the pair. Numbers from different rows never pair, so a number in a row of
its own has the full width.

**Why.** A row is how the author groups numbers. Pairing across rows could put
the last number of one group beside the first of the next. The prototype also
pairs within a row.

| Also considered | Why not |
| --- | --- |
| Any numbers that follow each other, also in different rows | Mixes groups the author kept apart |

**Recommendation followed:** yes, and settled numbers that share a column.

**Affects.** Four numbers placed in four rows of their own take four lines on a
phone.

**To change it.** One rule in the phone layout.

### PX61. The edit address opened on a phone (2026-12-26)

**Question.** Editing on a phone is not planned. What does an author see who
opens a page's edit address there?

**Chosen.** On a phone, the reading view of the draft with that line. Filters
can be tried. A phone is a device used mainly by touch whose screen is under 600
pixels on its shorter side, so turning it does not switch the view. A narrow or
zoomed-in window on a computer keeps the editor, with its columns stacked.
Tablets keep the editor too.

**Why.** On a phone the editor would be a poor version of something that is not
planned. But width alone also catches people on a computer. Someone who zooms to
200 percent in a window under 1,200 pixels has fewer than 600 left, and would
lose editing and be told to use a computer. The product promises WCAG AA, which
asks that zooming to 200 percent takes nothing away.

| Also considered | Why not |
| --- | --- |
| The reading view for every window under 600 pixels (recommended) | Takes editing away from people who zoom in or use a narrow window on a computer |
| The editor, squeezed into one column | Dragging and precise selection do not work well by touch, and the spec leaves touch dragging out |

**Recommendation followed:** in part. The same view, but only on phones.

**Affects.** Today the "Share" button, and so unpublishing, can be reached on a
phone from the editor. M16 has to decide whether that stays possible there.

**To change it.** One condition.

### PX68. Pictures in the desktop app (2026-12-26)

**Question.** The desktop app cannot fetch pictures from the file storage. What
does a page show there?

**Chosen.** The description, in the picture's place and at its size. A picture
without one reads "Picture without a description". Pictures cannot be added
there, and an empty spot says to use the browser. Pictures from old dashboards
that have a web address still show, as today.

**Why.** Nothing that works today is lost: dashboards show pictures only by web
address, and those keep working. The spec already shows descriptions when there
is no connection. Fetching files in the desktop app is separate work, and that
app is not released yet. A description is asked for but not required, so without
the extra text some places would be empty boxes that look broken.

| Also considered | Why not |
| --- | --- |
| The description, and an empty box when there is none (planned at first) | Looks like a fault |
| Keep copies of the pictures on that computer | A new kind of file to keep up to date, for an app that is not released |

**Recommendation followed:** yes, and added a text for pictures without a
description.

**Affects.** The same text shows in a browser without a connection.

**To change it.** Once the desktop app can fetch files, the pictures show there.
Nothing stored has to change.

### PX80. The background of things on a canvas area (2026-12-26)

**Question.** On a canvas area things can lie on top of each other. Which of
them get a background of their own?

**Chosen.** Everything gets a white background and a thin frame: text, numbers,
charts, tables, maps and pictures, with a little space inside. A picture without
a line of text under it may fill its frame to the edge. Readers see the same.

**Why.** The approved prototype draws it this way. A number on top of a map
cannot be read without a background either, and putting a number on a map is one
of the tasks that five people will be asked to do before everyone moves to the
new editor.

| Also considered | Why not |
| --- | --- |
| Only text (planned at first) | Numbers, axis labels and titles run into the map behind them |
| A switch for each item | One more setting, for something that has a good answer without it |

**Recommendation followed:** no. The approved prototype already answers this.

**Affects.** A chart alone on an area now has a thin frame around it, while a
chart on the page has none.

**To change it.** Style rules in one file. Pages are not affected.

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

## 2. Background technical context

```text
shared/models/DataPage/
├── DataPageDocument/                         (changed)
└── reader/                                   (new)
src/clients/dataPages/drafts/
└── DataPageDraftClient/                      (changed)
src/lib/ui/viz/                               (changed)
src/views/DataPageView/
├── page/PageView/                            (new)
├── page/filters/                             (changed)
├── reader/                                   (new)
└── DraftReaderView/                          (new)
```

<small>

| Unit | What it is |
| --- | --- |
| `DataPageDocument` | The saved shape of a page, including its header, blocks and filters. Its tree helpers visit and change blocks within nested layouts. |
| `reader` model | Prepares a copy of the page document for reading and supplies layout calculations shared by the editor and reader. |
| `DataPageDraftClient` | Reads and saves page drafts through the platform's draft storage. The saved-draft view uses it to obtain the document. |
| `viz` | The chart components that draw gadget results. Some measure their own available space to size the plot. |
| `PageView` | The editor's view switch and reading previews. It adapts the current editor document for the reader. |
| `filters` | The page's filter controls, shared by editing and reading views. They let a user change which data gadgets show. |
| `reader` view | Renders a page document as an article with its text, layouts, gadgets and filter choices. Both editor previews and the saved-draft view use it. |
| `DraftReaderView` | Loads a saved draft for the authenticated view address and displays it with the reader when available. |

</small>

## 3. Shape of the solution

The reader draws an article from a data page document. The in-editor previews supply the document currently in the editor, including changes still being saved. The authenticated view address supplies the saved draft after checking access. A touch phone opening the edit address uses the loaded draft with the same reader.

```mermaid
flowchart TD
  A["Current document in the editor"]
  B["Saved document at the view address"]
  C["Editor previews: Reader or Phone"]
  D["Standalone draft reader"]
  E["Data page reader receives the document and filter choices"]
  F["Article displays prepared blocks and live gadget results"]
  A --> C
  B -->|"Account can open the draft"| D
  C --> E
  D --> E
  E --> F
```
> *The editor preview and the view address supply different copies of the draft. Both use the same article renderer and layout rules.*

`DataPageReader` takes a document, a gadget data source<sup> G1</sup> and filter choices from its caller. The data source loads results for gadgets and looks up fields and filter values. `DataPageReader` prepares the blocks for reading and exposes the choices to those blocks. Keeping those inputs outside the article lets `LiveDataPageReader` and `PageReaderView` choose the draft and initialize their own filters. The reader's static import test follows runtime imports and excludes Tiptap, Puck and the editor session. The reload notice is shared with the existing viewer separately from this article.

## 4. The reader prepares a copy of the draft for reading

The article begins with a projection of the page document. `makeReaderDocument` takes the document supplied by either caller, asks `getLeftOutBlocks` which blocks to omit, then uses the document tree helpers to filter and rewrite the result. It removes author hints and blank optional header fields. Surviving blocks retain their IDs, so an ID from the draft can still identify the same block in the reader.

**File: `shared/models/DataPage/reader/makeReaderDocument/makeReaderDocument.ts`**

```typescript {4-8}
export function makeReaderDocument(
  document: Readonly<DataPageDocument.T>,
): DataPageDocument.T {
  const leftOut = getLeftOutBlocks(document);
  const kept = DataPageDocument.filterBlocks(document, (block) => {
    return !leftOut.has(block);
  });
  const readerDocument = DataPageDocument.mapBlocks(kept, _withoutHints);
  ...
}
```

### 4.1 An untouched spot can leave its heading or column empty

A draft can contain an unconfigured chart, an unchosen picture, or an empty text block with an author hint. The reader omits those unfinished spots. A blank paragraph without an author hint can remain as spacing. The reader's decision to remove a heading or layout depends on what was omitted inside it.

#### Step 1. `getLeftOutBlocks`

**File: `shared/models/DataPage/reader/getLeftOutBlocks/getLeftOutBlocks.ts`**

```typescript {7-14}
function _markPointlessHeadings({
  ...
}: Readonly<{
  ...
}>): void {
  ...
  [...blocks].reverse().forEach((block, reverseIndex) => {
    const index = blocks.length - 1 - reverseIndex;
    if (
      block.type === "heading" &&
      !_isSpacing(block) &&
      _isPointless(getFindings(_getBlocksUnderHeading({ blocks, index })))
    ) {
      leftOut.add(block);
    }
  });
}
```

`getLeftOutBlocks` processes inner lists before their containing columns, canvas items or boxes and returns a set of blocks to remove. Within each list, a heading's section ends at the next nonblank heading at the same or a higher level, even if that next heading will be removed. Visiting headings from the end lets a removed subheading count as an omission in the parent section.

For example, an author writes **Cases**, then **By county** one heading level lower, then leaves a chart unconfigured. The unconfigured chart makes **By county** empty. Removing that subheading makes **Cases** empty. A final heading **Thank you** stays when nothing was omitted beneath it. If these labels and the unfinished chart occupied a separate column by themselves, putting **Thank you** outside that column would let the column disappear too.

```mermaid
flowchart TD
  A["Check each block for an untouched spot or unreadable content"]
  B["Visit each heading from the end of its list"]
  C{"Was content omitted under this heading, with no readable content left?"}
  D["Omit the heading"]
  E["Keep the heading"]
  F["Pass each inner list's result to its containing layout"]
  A --> B --> C
  C -->|"Yes"| D
  C -->|"No"| E
  D --> F
  E --> F
```
> *A nonblank heading can be removed when an omission leaves its section without readable content. A peer heading still marks the end of the preceding section.*

#### Step 2. `DataPageDocument.filterBlocks`

The tree helper drops the marked blocks and repairs the layout around the survivors. When an omission removes an entire column and two or more columns survive, `repairDataPageRow` expands their widths in proportion to their saved widths, with rounding to whole units. A single surviving column can flatten into its parent list and carry the row's spacing above onto the first block. A plain blank column can still reserve space at wide widths.

#### Step 3. `DataPageDocument.mapBlocks`

The projection strips author hints from the surviving blocks. It also removes unfinished entries inside lists that survive. The header keeps the optional fields that have text or pictures. The reader gets the resulting document with the existing IDs of the surviving blocks, which lets a chart link address the same block after this projection.

#### An authored heading can stand on its own

The reverse walk in Step 1 requires both a section with omitted content and a section without retained content. Step 2 removes only marked blocks, and Step 3 cleans hints without removing a surviving heading. Thus **Thank you** still appears in the example even when **Cases** disappears.

### 4.2 The article reuses the draft's block styles

The article replaces editor controls with text and gadget output. The reader renders text, boxes and canvas items using the same block styles as the editor. The **Light background** and **Gray background** choices are kept on boxes that arrive with them. Both use the same padding and corner radius, and gray uses the darker fill. Charts and numbers draw from the reader's gadget data source<sup> G1</sup>. A reader's map is drawn only after every dataset in it has been checked.

![Two boxes with a light and a darker gray fill, each containing a title and a line of text.](2027-01-01_m14-reader-phone-assets/m14-box-surfaces.png)

> *The reader uses the saved surface to choose the fill. Both boxes retain their title and text.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The box with **Light background**. |
> | **B** | The box with **Gray background**. |

## 5. Rows and canvas items follow the width of the page

Once the reader has its list of blocks, `DataPageFrame` applies the draft's width and typography settings. The editor uses the same frame. Below 600 CSS pixels, the frame's container query stacks columns and canvas items. The **Phone** preview, a narrow browser window or desktop zoom can bring the frame below that threshold. The saved page width setting controls how wide the content can be inside the frame. The stored widths and positions still determine the wide presentation.

### 5.1 Consecutive numbers within a row can share a narrow line

The reader pairs numbers in reading order within each row, column by column from top to bottom. `ReaderRow` excludes wholly blank columns from the pairing inputs. The editor uses the same helper on adjacent single-number columns and on blocks within a column, keeping each column's box available for dragging. Left-to-right and right-to-left pages both use the logical start<sup> G2</sup> edge.

**File: `shared/models/DataPage/reader/getNumberPlaces/getNumberPlaces.ts`**

```typescript {6-9,11-14}
export function getNumberPlaces(
  blocks: ReadonlyArray<Readonly<{ id: string; isNumber: boolean }>>,
): ReadonlyMap<string, NumberPlace> {
  ...
  blocks.forEach(({ id, isNumber }, index) => {
    if (!isNumber) {
      runStart = index + 1;
      return;
    }
    const position = index - runStart;
    const isFirstOfPair = position % 2 === 0;
    const hasPartner = blocks[index + 1]?.isNumber === true;
    places.set(id, {
      side: !isFirstOfPair ? "end" : hasPartner ? "start" : "alone",
      ...
    });
  });
  ...
}
```

Take a row with numbers **10** and **20** separated by a wholly blank column. Add a paragraph after **20**, then a third number **30**. The first two numbers form a pair in two equal tracks, with a divider between them. The paragraph ends the run and **30** takes both tracks. The next row starts its own calculation, so the last number of one row cannot become half of a pair with the first number of the next row.

![A wide row shows the March, April and May numbers side by side.](2027-01-01_m14-reader-phone-assets/m14-wide-number-row.png)

> *All three numbers fit side by side at the draft's wide page width.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | March, the first number in the wide row. |
> | **B** | May, the third number in the wide row. |

![A narrow preview of County field report with 24 and 38 side by side and 31 below at full width.](2027-01-01_m14-reader-phone-assets/m14-phone-preview.png)

> *The third number uses the full line in the Phone preview after March and April share the first line.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The article title inside the narrow preview. |
> | **B** | A single row of three numbers adapted to the frame. |

### 5.2 Canvas items keep their overlap at wide widths

Unlike a row, a canvas saves a position and size for each item. `getCanvasItemStackOrder` looks at the item's saved top and logical start<sup> G2</sup> to work out its reading order. It sorts by top, forms bands within 32 pixels of the first top in each band, then sorts within each band from the start edge. `ReaderCanvas` uses that order for the stacked page and retains each item's original array index as its wide-layout paint order.

The saved horizontal offset is measured from the logical start<sup> G2</sup> edge in units of 1/1200 of the canvas width. The saved vertical offset is measured down from the top in CSS pixels. For items saved as A at (80 units from start, 10 px from top), B at (0 units from start, 30 px from top), and C at (15 units from start, 55 px from top), A and B are in the first band and C starts the second. The narrow page reads B, A, C. The wide page still paints A, B, C in saved order, so overlapping items keep the layering set by the author. Narrow items keep their own frames. An item holding a single gadget or picture keeps its saved canvas height. Other items grow to fit their contents.

![Wide canvas with Survey totals in front of Field notes and Next visit overlapping on the other side.](2027-01-01_m14-reader-phone-assets/m14-canvas-overlap.png)

> *Survey totals overlaps Field notes on the wide page because it comes later in the saved paint order.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | Field notes, the item saved first. |
> | **B** | Survey totals, the later item drawn in front of it. |
> | **C** | Next visit, the item whose top starts a second band. |

![The same canvas cards stack on a phone as Survey totals, Field notes, then Next visit.](2027-01-01_m14-reader-phone-assets/m14-canvas-phone-stack.png)

> *On a phone, Survey totals comes before Field notes because it starts farther left within the first band. The three items keep their borders.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | Field notes, second in the stack. |
> | **B** | Survey totals, first in the stack. |
> | **C** | Next visit, third in the stack. |

### 5.3 Charts retain a usable plot size when switching views

The mounted editor can temporarily be hidden, so a new measurement can have zero width or height. `MeasuredPlotRoot` waits for positive width and height and retains the last positive measurement while the chart is hidden. Bar, line, area, scatter and bubble charts measure the plot area within the gadget. Pie, donut, funnel and radar charts measure their own roots so their layout and labels use the dimensions of the plot itself.

## 6. Edit, Reader and Phone use the editor's live draft

Desktop authors can switch from the working editor to either reading preview. **Reader** uses the page's current width, and **Phone** uses a frame up to 390 CSS pixels wide. `PageViewArea` keeps the editor mounted and hidden during both previews. `PageReaderView` uses `DataPageEditorAdapter` to turn the current editor JSON into the data page document shape, then passes it through `ReadingArea`, which sizes the preview for `DataPageReader`. Switching directly between **Reader** and **Phone** keeps the preview and its current filter choices. Returning to **Edit** removes the preview.

![The Edit, Reader and Phone options above the editing area for County field report.](2027-01-01_m14-reader-phone-assets/m14-editor-switch.png)

> *The page view switch stays in the toolbar while **Edit** shows the editable draft.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The **Edit**, **Reader** and **Phone** choices. |
> | **B** | A paragraph in the editable document. |

```mermaid
stateDiagram-v2
  state "Editing the current draft" as Editing
  state "Reader preview at the page's width" as Reading
  state "Phone preview in a narrow frame" as Phone
  [*] --> Editing
  Editing --> Reading: Choose Reader
  Editing --> Phone: Choose Phone
  Reading --> Phone: Choose Phone
  Phone --> Reading: Choose Reader
  Reading --> Editing: Return to the editor
  Phone --> Editing: Return to the editor
```
> *An author can move directly between reading previews. The edit session remains mounted throughout.*

When the page is scrolled, `PagePlace` records a block ID and the block's offset from the top of the readable scroll area before switching views. If the same block exists in the destination, the app tries to restore its position relative to the destination's sticky filter bar. If the previous bar ended at 80 px and the block began at 96 px, the reader attempts to restore a 16 px gap. When the preview reports unfinished spots, **Show the first** takes priority over scroll restoration and selects the corresponding block in **Edit**.

![The Reader preview showing one omitted spot, a link to Show the first, and Back to editing above the page title.](2027-01-01_m14-reader-phone-assets/m14-reader-preview.png)

> *The preview explains that it left out an unfinished spot and can return directly to that spot in **Edit**.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The reader notice, including **Show the first**. |
> | **B** | **Back to editing**. |
> | **C** | The draft title rendered in the article. |

![The Phone preview notice with Show the first and Back to editing.](2027-01-01_m14-reader-phone-assets/m14-phone-preview-notice.png)

> *The Phone preview keeps the return controls visible above the narrow page.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The Phone preview notice and its shortcut to the first unfinished spot. |
> | **B** | **Back to editing**. |

## 7. The view address opens a saved draft for its editor

The authenticated view address `/<workspace>/dashboards/preview/<page-id>` uses the new reader when the Data Pages feature flag is enabled and the opening account can read the draft. The route identifies the page and account. `DraftReaderView` waits for a fresh account-scoped query before displaying anything from the draft. In the browser, the draft client checks that the draft row is available, reads the document, then verifies that its revision and update timestamp still identify the available draft.

| Result | What the account sees |
| --- | --- |
| The fresh draft query is still running | A loading placeholder. |
| The draft query fails | A load error with **Try again**, which runs the query again. |
| A readable draft in the current format | The draft article and its draft notice. |
| A draft uses a newer document format | The shared reload notice (§8.3). |
| The saved document fails validation | **We can't open this page**, with instructions for contacting support. |
| Access to a new-format page without an available draft | **This page is not published yet**. |
| Access to an existing-format page without an available draft | The existing page viewer, subject to its access rules. |
| No access to the page | The route's not-found view. |

```mermaid
stateDiagram-v2
  direction LR
  state "Waiting for a fresh draft read" as Waiting
  state "Load error with retry" as LoadError
  [*] --> Waiting
  Waiting --> LoadError: Draft query fails
  LoadError --> Waiting: Choose Try again
```
> *A failed draft query offers a retry.*

```mermaid
stateDiagram-v2
  state "Waiting for a fresh draft read" as Waiting
  state "Reading the saved draft" as Reading
  state "Page available without a draft" as Fallback
  [*] --> Waiting
  Waiting --> Reading: Draft can be read
  Waiting --> Fallback: Page is accessible without a draft
```
> *A fresh read can open the draft or fall back when the page is accessible without a draft.*

```mermaid
stateDiagram-v2
  state "Waiting for a fresh draft read" as Waiting
  state "Page cannot be found" as NotFound
  state "Notice asks for a reload" as NewFormat
  state "Notice reports an unreadable page" as InvalidFormat
  [*] --> Waiting
  Waiting --> NotFound: Page is missing or unavailable
  Waiting --> NewFormat: Draft format is newer than the app
  Waiting --> InvalidFormat: Saved document cannot be read
```
> *The fresh read can instead report an unavailable page, a newer format, or an unreadable document.*

![A title placeholder and three lines mark the page area while the saved draft loads.](2027-01-01_m14-reader-phone-assets/m14-draft-loading.png)

> *The loading placeholder occupies the article area while the fresh draft query runs.*

![A draft load error above a Try again button.](2027-01-01_m14-reader-phone-assets/m14-draft-retry.png)

> *The view address lets the reader retry a failed draft query.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The draft load error. |
> | **B** | **Try again** repeats the draft query. |

![The unreadable-page notice and its support instructions.](2027-01-01_m14-reader-phone-assets/m14-draft-invalid.png)

> *When the app cannot read the saved document, the notice gives the reader a support path.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The notice says the page cannot open. |
> | **B** | The notice explains how to contact support. |

![Unpublished page notice with a message that the page opens at this address after publication.](2027-01-01_m14-reader-phone-assets/m14-unpublished-notice.png)

> *The local browser fixture returned no available draft for this page, so the view address displayed the unpublished notice.*

With the flag off, the route uses the existing viewer. When the saved draft is readable, `DraftReaderPage` gives the draft to `LiveDataPageReader`, which supplies live gadget data and filter choices for that visit. The draft notice identifies who can see the page and the **Edit** link returns an eligible author to the edit address.

![The draft notice and Edit link above the title County field report.](2027-01-01_m14-reader-phone-assets/m14-saved-draft.png)

> *The view address shows the saved page for reading and gives its editor a route back to the editing view.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The draft notice identifies who can see the page. |
> | **B** | **Edit** opens the edit address. |
> | **C** | The saved draft’s title. |

An author can open the edit address on a touch phone and read the loaded draft there. The phone check requires a coarse primary pointer and a shorter screen edge below 600 CSS pixels. Rotating such a phone retains the reading route. A narrow mouse-operated desktop window retains the editor and may stack the columns. The phone read view provides the prompt to edit on a computer and still allows filter interaction.

![A phone reading the edit address, with the computer editing prompt above a compact filter bar and a stacked row.](2027-01-01_m14-reader-phone-assets/m14-phone-edit-address.png)

> *Opening the edit address on a touch phone leaves filter controls and draft content available.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The notice to edit on a computer. |
> | **B** | The folded **Page filters** bar. |
> | **C** | The draft’s stacked number row. |

## 8. The filter bar stays visible as readers scroll and chart links open below it

The reading view starts with the draft's saved filter defaults. `useFilterChoices` keeps later choices in the open reader, where gadgets use them to query their data. Changing a choice leaves the saved draft intact.

```mermaid
stateDiagram-v2
  state "Reader uses the saved filter defaults" as Defaults
  state "Reader uses locally changed filter choices" as Changed
  [*] --> Defaults: Open a fresh reading view
  Defaults --> Changed: Change a filter choice
  Changed --> Defaults: Choose Reset
  Changed --> [*]: Close the reading view
```
> *Closing the reading view discards local choices. Switching directly between Reader and Phone keeps the choices because the preview stays mounted.*

A filter below a gadget title applies to that gadget. Each gadget's settings determine which page filters apply to its data.

![The Reports by month title above a Chart clinic filter.](2027-01-01_m14-reader-phone-assets/m14-chart-filter.png)

> *The Chart clinic filter sits below the title of the chart it affects.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The chart's title. |
> | **B** | The filter for this chart. |

### 8.1 A narrow filter bar wraps, then puts extra choices behind an overflow button

The sticky bar stays above the article as the user scrolls. The folded narrow layout uses at most two lines. `getShownFilters` budgets two slots per line, reserves a slot where **Reset** may appear, and gives the overflow button a slot when needed. For nine filters with the reset slot reserved, the folded bar shows two filters and **7 more**. If overflow is needed, filters already in use move to the first slots, with their current placement pinned while someone interacts with the bar.

```mermaid
stateDiagram-v2
  state "Compact bar shows a subset of filters" as Folded
  state "Expanded bar shows all filters" as Expanded
  [*] --> Folded
  Folded --> Expanded: Open the overflow button
  Expanded --> Folded: Press outside or leave with the keyboard
```
> *The first newly visible filter takes focus on expansion. When interaction leaves the bar and its menus, the bar folds and recomputes its visible order.*

A filter menu on a narrow page is sized to the article width minus 32 CSS pixels. In **Phone** preview the menu fits within the preview frame. On the standalone page it can use the viewport below the article. Pressing Escape returns focus to the filter that opened the menu. Touch-sized clear controls remain separate from their neighbors when the bar wraps.

![Six filters shown in the compact bar after the overflow button expands it.](2027-01-01_m14-reader-phone-assets/m14-expanded-filters.png)

> *Opening the overflow button brings the remaining filters into the same bar.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The expanded **Page filters** bar. |
> | **B** | A filter that was hidden while the bar was folded. |

![A Contains field inside a menu positioned across the available phone width.](2027-01-01_m14-reader-phone-assets/m14-phone-filter-menu.png)

> *The filter menu uses the space within the page margins.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The **Page filters** bar behind the menu. |
> | **B** | The **Contains** field in the open menu. |

![The selected County filter and its clear control in a folded phone filter bar.](2027-01-01_m14-reader-phone-assets/m14-filter-clear.png)

> *The close icon clears the current County choice.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The County filter with the saved choice of Kern. |
> | **B** | The **Clear County** button. |

![The phone filter bar shows County set to All and displays Reset.](2027-01-01_m14-reader-phone-assets/m14-filter-reset.png)

> *After County is cleared, Reset appears and can restore the saved choices.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The County filter after clearing the selection. |
> | **B** | **Reset**, available while the current choices differ from the saved defaults. |

### 8.2 A chart link waits for the filter bar to be measured

The `tile` search parameter contains the block ID to highlight, for example `?tile=m14-linked-chart`. `DataPageReader` scopes `useHighlightTile` to its article. `useStickyBar` makes the current bar height available to chart navigation. With filters present, `DataPageReader` waits for the article width before enabling the link. The hook then waits briefly for the tile<sup>G3</sup> to appear and for any sticky filter bar's measured height to match its rendered height. It then scrolls the tile below the bar, with a 16 CSS pixel gap where there is enough space, focuses the tile, and shows a temporary outline. An absent or unknown tile ID leaves the page at its normal reading position.

```mermaid
stateDiagram-v2
  state "Reader waits for the chart" as Waiting
  state "Reader keeps its normal reading position" as Unmoved
  state "Reader positions, focuses and outlines the chart" as Outlined
  state "Chart outline is gone" as Cleared
  [*] --> Waiting: Open a link to a chart
  Waiting --> Outlined: Chart renders and any sticky bar is measured
  Waiting --> Unmoved: Wait expires
  Outlined --> Cleared: Outline interval ends
```
> *The chart lands below the rendered bar, including when narrow filters wrap to a second line.*

![The linked chart begins just below the two-line sticky filter bar.](2027-01-01_m14-reader-phone-assets/m14-linked-chart.png)

> *The linked chart frame appears just below the sticky filters while its results load.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The sticky **Page filters** bar. |
> | **B** | The chart named in the view address. |

### 8.3 A newer draft shows the shared reload notice

The same view address handles drafts saved in a format that the running app cannot yet open. The draft reader uses the same **Reload to open this page** notice as the existing viewer, with a light surface for the message. If the draft still requires a newer version of Avandar after the reload, the notice tells the user to ask a workspace admin. A reload attempt without a connection leaves the **Reload** button available.

![The Reload to open this page notice and Reload button on a white surface.](2027-01-01_m14-reader-phone-assets/m14-reload-notice.png)

> *A draft in a newer format uses the shared reload notice.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The notice explains why the page needs a reload. |
> | **B** | **Reload** asks the app to open the page in the latest version. |

## 9. Deliberately not handled

The reader builds on the earlier page format, draft saving, page layout, gadget, filter, picture and setup work. The pull request targets `feat/data-pages-filters`. Its diff may also show page setup and templates until upstream PR #440 merges. This walkthrough covers the reader changes.

The new publishing screen, PDF output, integrations and the move of old dashboards follow this work. Old dashboard conversion and the dashboard list changes, including copying, type filtering and the offline copy, are parallel work.

## 10. Open questions

There are no open questions for the reviewer.

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Follow the local development setup in `README.md` and the shared stack rules in `docs/rules/local-supabase.md`. With the seeded local stack running, start the frontend with the Data Pages flag. Open `/avandar-labs/dashboards` on the port the command prints and sign in with the seed account in `seed/SeedData.ts`. If **Select your plan** appears, choose **Select Plan** on **Avandar Free** in the local workspace.

   ```sh
   data_page_dev_port="$(./scripts/utils/get-dev-server-port.sh)"
   VITE_APP_URL="http://localhost:${data_page_dev_port}/" VITE_FEATURE_FLAGS=enable-data-pages \
     pnpm exec vite --host 127.0.0.1 --port "$data_page_dev_port" --strictPort
   ```

2. Click **Create a dashboard**. Fill **Page title**, press Enter, and type the body text below. In a new paragraph, type `/` and select **Chart** without configuring it. Wait for **Saved**.

   > County field report

   > The spring sample includes three counties.

3. Select **Reader** in **Page view**. Confirm the body text appears and the empty chart is left out. Click **Show the first** and confirm **Edit** reopens at the omitted block. Select **Phone** and confirm the preview narrows. Click **Back to editing** and confirm the same draft remains editable.
4. Copy the page ID from the end of the edit address. Open the following path on the same local origin in another tab, replacing `<page-id>` with the ID. Confirm the draft notice, the same body text, and the **Edit** link.

   ```text
   /avandar-labs/dashboards/preview/<page-id>
   ```

5. Emulate a touch phone with a 390 by 844 screen and open the edit address. Look for **Open this page on a computer to edit it.** Rotate the emulated phone and reload. Then open the same address in a desktop context with a narrow viewport and confirm that the editing controls remain available.
6. Stop the frontend started in step 1 so Playwright can start its own. Leave the local stack and Edge Functions running as described under end-to-end tests in `README.md`. Run the reader spec for **Reset**, the chart URL, narrow stacking, and saved-draft access. Run the phone filter-bar spec separately for overflow and dismissal.

   ```sh
   pnpm test:e2e data-page-reader.spec.ts
   ```

   ```sh
   pnpm test:e2e data-page-filter-bar-phone.spec.ts
   ```

7. Run the shared reload-notice tests, then run the save-conflict cases. Confirm the notice suite passes and the conflict cases verify that editing controls lock until the user resolves the conflict.

   ```sh
   pnpm test:frontend src/views/DataPageView/notices/ReloadNotice/ReloadNotice.test.tsx
   ```

   ```sh
   pnpm test:e2e data-page-saving.spec.ts --grep "editing after a save conflict"
   ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** gadget data source | The reader's supply of results for gadgets and of the fields and values available to their filters. |
| **G2** logical start | The reading-order start edge of a page, on the left in left-to-right text and on the right in right-to-left text. |
| **G3** tile | A rendered block, column or canvas item that a link can scroll to by passing its ID in the `tile` URL parameter. |

</small>
