# Arranging data page blocks side by side

<small>Prepared December 29, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>163</td><td>Insertions (+)</td><td>15,686</td></tr>
> <tr><td>Added</td><td>107</td><td>Deletions (-)</td><td>361</td></tr>
> <tr><td>Deleted</td><td>2</td><td>Net change</td><td>+15,325</td></tr>
> </table>

</small>

## 1. Purpose

Until this change, a data page author could type text and keep individual charts or tables, but every block stacked in a single vertical column. Rows and callout boxes<sup> G2</sup> already stored on a page opened as locked placeholders that nobody could edit, resize, or rearrange, and authors had no way to drag blocks side by side, adjust column widths or block heights, or insert a new paragraph above a leading row or box.

This change:

- Makes rows, columns, and callout boxes<sup> G2</sup> editable in the data page editor and repairs broken row shapes automatically (§4).
- Moves blocks, scales column widths, and matches side-by-side gadget<sup>G5</sup> heights in a single undo step (§5).
- Adds pointer dragging with live drop indicators<sup> G4</sup>, column-width and gadget<sup>G5</sup>-height resizing, and editable row, column, and callout<sup>G2</sup> views (§6).
- Adds the block menu, keyboard arrangement shortcuts, paste safety for nested layouts, writing above a leading row or box, and read-only enforcement (§7).
- Updates eight locale message catalogs and includes two design-spec decision entries plus an earlier milestone note (§8).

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

### PX13. Moving a block sideways without a mouse (2026-12-26)

**Question.** The design lists "Move up", "Move down" and "Put beside" as the
ways to arrange blocks without dragging. With those three, a block can become a
new column but can never go under the block in another column.

**Chosen.** "Move left" and "Move right" are added. They put the block at the
bottom of the next column on that side of the screen. Left always means left on
the screen, also on an Arabic page, where that is the next column in reading
order. At the outer edge they are greyed out. Each move is one undo and is
announced.

**Why.** This milestone is done only when a tall block beside two stacked ones
can be built with the keyboard alone. With the three actions that is impossible.

| Also considered | Why not |
| --- | --- |
| Only the three actions in the design | The required layout cannot be built by keyboard |

**Recommendation followed:** yes.

**Affects.** Two more entries in the block menu, shown only for a block in a
row.

**To change it.** Remove two entries. Pages are not affected.

### PX14. What a callout looks like and can become (2026-12-26)

**Question.** A callout<sup>G2</sup> is a box around other blocks. Is there one entry for it
in the add menu, or one for each look?

**Chosen.** One "Callout<sup>G2</sup>" entry that starts with the info look. The block menu
offers plain, card, info and warning. A box from an old dashboard with another
look keeps it, and the menu shows it as the current one. Info and warning carry
an icon as well as a color.

**Why.** The add menu stays short, and changing one's mind does not mean
starting again. `PRODUCT.md` says that color is never the only signal, and
today's callout<sup>G2</sup> has an icon too.

| Also considered | Why not |
| --- | --- |
| One entry in the add menu for each look | Four entries for one thing |

**Recommendation followed:** yes, and added the icon and what happens to other
looks.

**Affects.** Uses the colors the app already has for states. No second accent
color.

**To change it.** Add entries to the add menu. Saved pages stay as they are.

### PX15. Getting a block in and out of a box without a mouse (2026-12-26)

**Question.** With the keyboard, does "Move down" take a block into the callout<sup>G2</sup>
below it, or past it?

**Chosen.** Into it, and out at the other end. Each such step is announced, such
as "Moved into the callout<sup>G2</sup>". A block that is not allowed inside goes past it.
Rows are still passed over, because "Put beside" is the way into a row.

**Why.** It needs no new word and no new entry. A box reads from top to bottom
like the page around it.

| Also considered | Why not |
| --- | --- |
| Past it, with a separate "Move into the box above" | One more action to find and learn |

**Recommendation followed:** yes.

**Affects.** Moving a block past a long box takes one step for each block in it.
Dragging the block, or moving the box, is quicker.

**To change it.** Two rules in one place. Pages are not affected.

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

### PX17. Where a block's handles sit (2026-12-26)

**Question.** Where are the controls for moving a block, adding below it and
opening its menu?

**Chosen.** A block across the page has a grip<sup>G1</sup> and a "+" in the empty margin
beside it. A block in a column has only a grip, on its top corner. Dragging the
grip moves the block and clicking it opens the block menu.

**Why.** This is how the approved prototype works. The design says handles show
near the pointer or on the selected block, not everywhere at once.

| Also considered | Why not |
| --- | --- |
| A toolbar on the title line of every block | Text has no title line, and a page of paragraphs would look like a form |

**Recommendation followed:** yes.

**Affects.** In a column, adding a block means typing `/` or dragging one there.

**To change it.** Two components. Pages are not affected.

### PX20. Opening the block menu from the keyboard (2026-12-26)

**Question.** Which keys open the block menu?

**Chosen.** Escape, with the cursor in text, selects the block around it.
Shift+F10 and the Menu key open the block menu when a whole block is selected.
While the cursor is in text they keep opening the browser's own menu. Cmd or
Ctrl with "/" opens the block menu from anywhere, but only where "/" needs no
Shift.

**Why.** In text, Shift+F10 and the Menu key are how people who use only a
keyboard reach the browser's spelling suggestions, and taking them away would be
a loss. On a German keyboard Ctrl with "/" is Ctrl+Shift+7, which the editor
already uses for a numbered list. Escape first works on every keyboard.

| Also considered | Why not |
| --- | --- |
| Shift+F10 and the Menu key everywhere (recommended) | Takes away the browser's menu while writing |
| Only Cmd or Ctrl with "/" | Collides with the numbered list on German keyboards |

**Recommendation followed:** in part. The same keys, but not while the cursor is
in text.

**Affects.** Escape closes an open menu or toolbar first. Typing must not
replace a text block selected this way.

**To change it.** Three key bindings.

### PX21. Arrow keys on the gap between two columns (2026-12-26)

**Question.** Dragging a gap stops at quarters and thirds. What do the arrow
keys do when the gap has the focus?

**Chosen.** An arrow goes to the next stop, and Shift with an arrow moves 1%
without stopping.

**Why.** The design asks for "the same stops with arrow keys". Going from a half
to two thirds is one key press instead of seventeen.

| Also considered | Why not |
| --- | --- |
| An arrow moves 1%, Shift with an arrow goes to the next stop | Makes the common case the hard one |
| Alt with an arrow for the small step, as Alt turns stops off while dragging | Alt with the left arrow is "Back" in browsers on Windows |

**Recommendation followed:** yes.

**Affects.** Shift means a smaller step here and a larger one in a canvas area.
The gap's label for screen readers should say so.

**To change it.** Two key bindings.

### PX65. "Wider than the text" in the block menu (2026-12-26)

**Question.** On a narrow page, a chart, picture, row or canvas area can be
wider than the text. Is that one entry in the block's menu that is on or off, or
an entry whose words change?

**Chosen.** One entry, "Wider than the text", that shows whether it is on.
Pressing it turns it on or off, the menu stays open, and each press is one undo.
Its words never change, and screen readers hear whether it is checked. It is
there only on a narrow page, and only for blocks that can be wider.

**Why.** The approved interaction design calls it a switch, and the approved
prototype shows it as one in this same menu. A switch shows how the block is set
now. An entry that changes its words shows only what would happen next, so the
person has to work out the rest.

| Also considered | Why not |
| --- | --- |
| Two entries, one at a time, with different words (planned at first) | Differs from the approved design, and hides how the block is set now |

**Recommendation followed:** no. The approved design already answers this.

**Affects.** The block menu can now show an entry that is on or off, which later
entries can use too. One text less to translate.

**To change it.** Give the entry a second text and leave out the mark. Saved
pages are not affected.

### PX75. Heights when two blocks are put side by side (2026-12-26)

**Question.** Someone puts a chart beside a taller map. Does the chart become as
tall as the map?

**Chosen.** Yes. A chart, table or map that is put beside a taller one becomes
as tall as that one. What counts is the height people see, also when nobody has
changed it by hand. Nothing ever gets shorter by itself. A headline number<sup> G6</sup> keeps
its own height. One undo takes back the move and the height together.

**Why.** The approved prototype matches heights too, and leaves numbers out. A
number as tall as a map would be mostly empty space, and a second number below
it would land far down the page. The prototype also makes a tall block shorter,
which would squeeze a map that is dropped beside a small chart.

| Also considered | Why not |
| --- | --- |
| Every kind of block, headline numbers<sup> G6</sup> too (planned at first) | Leaves a number in a tall empty space |
| Take the other block's height, also when it is smaller, as in the prototype | Makes a map too small to read |
| Never change a height | Two charts of different heights side by side is the common case, and has to be fixed by hand each time |

**Recommendation followed:** in part. The same rule, but not for numbers, and it
counts the height people see.

**Affects.** A second chart dropped below the first makes that column taller
than the map. The heights are then evened out by hand. The ready-made row "Map
and two charts" starts out even.

**To change it.** One rule in one place. Pages already made stay as they are.

### PX76. What follows the pointer while a block is dragged (2026-12-26)

**Question.** While someone drags a block, does anything move along with the
pointer?

**Chosen.** Yes, a small label with the block's icon and name, such as "Cases by
county". For text it shows the first words. The block still fades where it is,
and the blue line still shows where it will land.

**Why.** In the approved prototype a small picture of the block follows the
pointer. On a long page the view scrolls during a drag. The faded block is then
out of sight, and nothing on the screen says what is being moved.

| Also considered | Why not |
| --- | --- |
| Nothing (planned at first) | Differs from the approved prototype, and loses sight of the block on long pages |
| A small picture of the block, as in the prototype | A copy of a live map comes out blank, and the picture covers the place where the block will land |

**Recommendation followed:** in part. Something follows the pointer, but not a
picture.

**Affects.** One more thing on the screen, only during a drag.

**To change it.** Leave out the label. Pages are not affected.

### PX77. Selecting a row, a callout or a canvas area with the keyboard (2026-12-26)

**Question.** Escape selects the block around the cursor (PX20). How does
someone select the row, callout<sup>G2</sup> or canvas area around that block without a
mouse?

**Chosen.** With Escape again. Each press goes one step out: from the text to
its block, and then to the row, callout<sup>G2</sup> or canvas area around it. In a canvas
area, the item the text lies in comes first. Enter goes back into a text block,
and on a canvas area into a chart or map. On a row, a callout or a canvas area
as a whole, Enter starts a new line below it. An open menu or toolbar closes
before anything else.

**Why.** It is one key to learn, and it is the only way to a whole row without a
mouse. Moving, resizing, copying or deleting the row starts from there, and so
does writing below a row at the end of a page.

| Also considered | Why not |
| --- | --- |
| Escape a second time selects nothing | A row could then not be moved, copied or deleted from the keyboard |
| An entry "Select the row" in the block menu | A longer menu for something one key can do |

**Recommendation followed:** yes.

**Affects.** Belongs together with PX20. The same keys work everywhere on a
page.

**To change it.** Two key bindings. Pages are not affected.

### PX78. The keys that move a block up and down (2026-12-26)

**Question.** Which keys move a block up or down the page?

**Chosen.** Alt+Shift with the up or down arrow (Option+Shift on a Mac). Left
and right have no keys of their own. "Move left" and "Move right" are in the
block menu.

**Why.** Word on Windows moves a paragraph with the same keys, and the design
describes the people who write these pages as at home in documents. The
prototype used Alt with an arrow, but on a Mac those keys take the cursor from
paragraph to paragraph while writing.

| Also considered | Why not |
| --- | --- |
| Alt with an arrow, as in the prototype | Takes away a way to move the cursor on a Mac |

**Recommendation followed:** yes.

**Affects.** On a Mac, Option+Shift with the up or down arrow no longer selects
text up to the edge of the paragraph. Shift with an arrow still selects text.

**To change it.** Two key bindings.

### PX79. The title of a callout (2026-12-26)

**Question.** On today's dashboards a callout<sup>G2</sup> has a title of its own. Does a new
callout on a page have one?

**Chosen.** No. A callout<sup>G2</sup> holds other blocks, so its title is simply a heading
or a bold line at the top. A box from an old dashboard keeps its title, and the
title can be changed or cleared there.

**Why.** There is one way to write a heading, inside a callout<sup>G2</sup> and outside. A
separate title would be a small form in the middle of a page people type on.

| Also considered | Why not |
| --- | --- |
| A title field on every callout<sup>G2</sup>, as on dashboards today | Two ways to do the same, and one more empty field to fill or ignore |

**Recommendation followed:** yes.

**Affects.** Only new callouts.

**To change it.** Show the field on every callout<sup>G2</sup>. The page format already has a
place for it.

### PX92. The height of a chart when something taller is put beside it (2026-12-26)

**Question.** A chart that is put beside a taller map grows to the map's height
(PX75). What if it is the other way round, and the map is put beside a chart
that is already there? Does that chart grow too?

**Chosen.** Yes, if it still has its usual height. Every chart, table or map in
that row then grows to the height of the new one, as long as it is alone in its
column. One with a height of its own, set by hand or by a template, stays as it
is. So does a headline number<sup> G6</sup>. Nothing gets shorter, and one undo takes back the
move and all heights together.

**Why.** The same two blocks should not end up level when the chart is moved,
and uneven when the map is. In the approved prototype they are level either way.
In the block menu, "Put beside" always moves the lower block, so without a mouse
a map below a chart would always end up uneven. The row is as tall as the map
anyway, so nothing below it moves. A height that someone chose is worth keeping,
but a usual height was chosen by nobody.

| Also considered | Why not |
| --- | --- |
| Only the moved block grows (planned at first) | Which of the two was dragged would decide whether they are level. The heights would have to be evened out by eye, because dragging a height has no stops |
| The one that was there always grows, also when someone set its height | Changes a size someone chose, on a block they did not touch |

**Recommendation followed:** in part. A height that someone set stays, as
recommended. A usual height does not.

**Affects.** Once a chart has grown it has a height of its own, and keeps it
when the map is moved away. When a second chart is then dropped below the first,
that column is taller than the map, as in PX75. The test with five people
includes a tall map beside two charts, so it shows whether this gets in the way.
Charts from converted dashboards have a stored height and stay as they are.

**To change it.** Take out one rule in one place. Pages already made stay as
they are.

### PX93. The height of a chart that fills an empty column (2026-12-26)

**Question.** A ready-made row such as "Two equal columns" arrives with empty
columns. Someone puts a map in one and a chart in the other. Do they end up
level, as when a chart is put beside a map (PX75, PX92)?

**Chosen.** Yes. A chart, table or map that fills an empty column grows to the
height of a taller block beside it, by the same rule. The other way round, a
chart that is already in the row and still has its usual height grows to a
taller map that fills the empty column. It makes no difference how the block
gets there: dragged, moved with the block menu, or added with a button in the
empty column or with `/`. Nothing gets shorter, a block already in the row keeps
a height that someone set, and a headline number<sup> G6</sup> keeps its own. One undo takes
it all back.

**Why.** The approved prototype does this for blocks that are dropped and for
new ones, so that the row stays level. A ready-made row is the easiest way to
get two things side by side, and the buttons in its empty columns are there to
fill it. "Map" in one column and "Chart" in the other would otherwise end up
uneven, because their usual heights differ.

| Also considered | Why not |
| --- | --- |
| Leave the usual height (planned at first) | The same map and chart would be level when one is put beside the other, and uneven in a ready-made row |
| Only for blocks that are dropped or moved there | The buttons in an empty column are the most visible way to fill it, and the row would still end up uneven |
| Give empty columns a height of their own, as in the prototype | The page format would have to store it, for the same result |

**Recommendation followed:** none was made.

**Affects.** An empty column that is left after its last block was cleared works
the same way. The ready-made row "Map and two charts" brings its own heights and
stays as it is.

**To change it.** Take the rule out for empty columns. Pages already made stay
as they are.

## 2. Background technical context

```text
shared/models/DataPage/
└── DataPageDocument/
src/views/DataPageView/
├── document/
│   ├── DataPageEditorAdapter/
│   └── DataPageBlockAdapters.ts    (changed)
├── layout/                         (new)
├── editor/
│   ├── DataPageUpkeep/             (changed)
│   ├── SlashMenu/
│   │   └── AddLine/
│   ├── joinUndoBurst/
│   │   └── joinUndoBurst.ts
│   └── nodeViews/                  (changed)
├── gadgets/
│   └── GadgetViews.ts
├── widgets/
│   └── createWidgetHostRegistry/   (changed)
└── page/
    ├── DataPageEditor.tsx          (changed)
    ├── DataPageFrame/
    └── PageOverlays/               (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `DataPageDocument` | The stored JSON format for a data page, including its blocks, 1,200-unit column widths, and validation rules. `DataPageEditorAdapter` translates it to and from the editor, and `DataPageUpkeep` checks storage validity against it. |
| `DataPageEditorAdapter` | Converts a saved `DataPageDocument` into ProseMirror nodes when a page opens and serializes the editor document back to JSON when the page saves. Delegates each block type to `DataPageBlockAdapters`. |
| `DataPageBlockAdapters` | Registry mapping each stored block type to its ProseMirror node schema and serializer. Any stored block without a registered adapter opens as an uneditable `lockedBlock`. |
| `layout` | Framework-free layout operations that compute column widths, drop targets, block moves, and side-by-side gadget<sup>G5</sup> heights as pure ProseMirror transaction edits. Called by pointer drags, the block menu, keyboard shortcuts, and `DataPageUpkeep`. |
| `DataPageUpkeep` | ProseMirror plugin that runs after every document-changing edit to repair broken rows, normalize column widths, and keep block and filter IDs unique. Runs inside the user's own transaction so repairs undo with the edit. |
| `AddLine` | Temporary blank paragraph opened by the `+` handle or slash command so an author can insert a block without leaving an empty line behind if they cancel. Written outside undo history, so layout edits close it first. |
| `joinUndoBurst.ts` | Helper that groups rapid repeated edits (such as keyboard column-resize steps or repeated block-menu size steps within 800 ms) into a single ProseMirror undo step via transaction composition metadata. Called by `LayoutStyles.commit` and `BlockActionRunner.run` (as well as title and gadget<sup>G5</sup> updates). |
| `nodeViews` | Custom ProseMirror DOM renderers for rows, columns, callout boxes<sup> G2</sup>, gadgets<sup>G5</sup>, and locked blocks<sup> G8</sup>. They draw interactive column gaps<sup> G3</sup>, resize handles, and selection outlines while keeping native browser drag disabled. |
| `GadgetViews` | Registry of gadget<sup>G5</sup> kinds this version of the app can draw, along with each kind's default height, minimum height, and whether it keeps its own height beside taller blocks. Read by `RowHeights` and gadget node views. |
| `createWidgetHostRegistry` | Registry that holds one off-editor DOM host element per gadget<sup>G5</sup> block so each gadget's live rendered widget<sup>G14</sup> (its mounted chart, map, or table) survives ProseMirror node-view teardown and remount when an author drags a gadget or a whole row. |
| `DataPageEditor` | Top-level React view for an open data page, combining the toolbar, page sheet, editor instance, and autosave session. Propagates `isReadOnly` to the editor and page controls. |
| `DataPageFrame` | Outer page sheet wrapper shared by the editor and future published-page reader. Defines the `page` CSS container (`container: page / inline-size`) that `RowBlock.module.css` and `ColumnNodeView.module.css` query to stack columns vertically and hide column gaps<sup> G3</sup> below 600 px. |
| `PageOverlays` | Portal layer rendered over the editor surface for active pointer gestures and screen-reader status announcements. Draws the dragged block label, drop indicator<sup> G4</sup> line, column width badge, and snap guide<sup> G11</sup>. |

</small>

## 3. Shape of the solution

This section maps how user actions travel from the browser through pure layout math and ProseMirror transactions back to the stored page format, and how the five strands below depend on one another.

The change splits layout editing into four layers with a strict dependency direction. At the base, two block adapters (`RowBlockAdapter` and `ContainerBlockAdapter`) teach the editor schema how to represent stored rows, columns, and boxes, and shared CSS modules establish how rows and callouts render at both desktop and narrow (< 600 px) widths (§4). On top of the schema sits a framework-free `layout/` layer that computes column widths, drop targets, block moves, and side-by-side gadget<sup>G5</sup> heights as pure ProseMirror transaction edits (§5). Pointer handlers and custom node views bridge the browser DOM to that layer without mutating the document during a drag: `LayoutStyles` previews column widths, heights, and vertical spacing as ProseMirror node decorations, and `PageOverlays` renders the drag label, landing line, and width badge until release commits one undo step (§6). Finally, `BlockActions`, keyboard shortcuts, clipboard guards, `OpeningLineInput`, and `DataPageEditability` route every non-pointer action through the same layout operations and enforce read-only mode (§7). Locale catalog updates and two design-spec rows ship independently on the same branch (§8).

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 280}}}%%
flowchart TD
  A["Pointer grips, column gaps,<br/>block menu, and keyboard keys"]
  B["Interactions and BlockActionRunner<br/>close temporary AddLine and<br/>commit focused box titles"]
  C["Pure layout engine in layout/<br/>findDropTarget, BlockMoves, BlockSizes,<br/>ColumnWidths, RowHeights"]
  D["Live preview state only<br/>LayoutStyles decorations<br/>and PageOverlays portal"]
  E["Single ProseMirror transaction<br/>closeHistory or joinUndoBurst"]
  F["DataPageUpkeep appendTransaction<br/>PageRows.normalize,<br/>unique block and filter IDs"]
  G["Node views and shared CSS<br/>Row, Column, Box, Gadget views<br/>and WidgetHostRegistry"]
  H["DataPageEditorAdapter.fromEditor<br/>validated DataPageDocument JSON"]

  A -->|"on drag move"| B
  B -->|"compute preview"| C
  C -->|"no document write"| D
  B -->|"on drop, resize release,<br/>or menu action"| C
  C -->|"one transaction"| E
  E -->|"repair invariants"| F
  F -->|"render and refresh<br/>gap ARIA"| G
  F -->|"on save"| H
```

> *Every pointer drag and resize renders through `LayoutStyles` decorations or `PageOverlays` while moving, and touches the ProseMirror document only once on release so each gesture is one undo step.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Interactions** | `createPageInteractions`, the pointer-gesture controller for block drags and resizes (§6.2). |
> | **BlockActionRunner** | Executes block-menu and keyboard actions through the same layout operations (§7.1). |
> | **LayoutStyles** | ProseMirror plugin that applies inline CSS custom properties as node decorations for live resize previews (§6.3). |
> | **closeHistory** | ProseMirror history helper that seals a transaction as its own undo step. |
> | **joinUndoBurst** | Helper that groups rapid repeated keyboard resize steps into one undo step (§6.3). |
> | **PageRows.normalize** | Upkeep repair pass that unwraps one-column rows, rescales column widths to 1200, and upgrades unwrapped boxes (§4.3). |

## 4. Row and box schema adapters keep stored layouts valid across page and column contexts

This strand opens the data model that every later layout feature manipulates. Before any block can be dragged side by side or placed in a callout<sup>G2</sup>, the editor schema must represent rows and boxes without letting columns contain nested rows, CSS must lay out columns and narrow-page stacking consistently, upkeep must repair partial edits, and the external widget<sup>G14</sup> host registry must survive moving a row with many live gadgets<sup>G5</sup>.

### 4.1 RowBlockAdapter and ContainerBlockAdapter separate page-level and column-level nesting

Previously, `DataPageBlockAdapters` registered only text blocks and gadgets<sup>G5</sup>, so any stored `row` or `container` block arrived in the editor as an opaque `lockedBlock` atom. Registering `RowBlockAdapter` and `ContainerBlockAdapter` makes both editable while enforcing the stored format's rule that a row cannot appear inside a column.

In the stored `DataPageDocument` format, both a top-level box and a box inside a column share `type: "container"`, and the schema restricts nested blocks by position (`ContainerBlock` vs `CellContainerBlock`). ProseMirror content expressions depend on a node's type name rather than its ancestor chain, so `ContainerBlockAdapter` splits one stored block type into two ProseMirror node types: `container` (`group: "pageBlock"`, `content: "pageBlock+"`) and `cellContainer` (`group: "pageBlock cellBlock"`, `content: "cellBlock+"`). Both serialize back to `{ type: "container", ... }` on save.

**File: `src/views/DataPageView/document/blockAdapters/ContainerBlockAdapter.ts`**

```typescript {3-4,12-13}
const ContainerNode = Node.create({
  name: "container",
  group: "pageBlock",
  content: "pageBlock+",
  isolating: true,
  draggable: false,
  ...
});

const CellContainerNode = ContainerNode.extend({
  name: "cellContainer",
  group: "pageBlock cellBlock",
  content: "cellBlock+",
  parseHTML: () => {
    return [{ tag: 'div[data-page-box="cell"]' }];
  },
  ...
});
```

`CellContainerNode` deliberately sits in both the `pageBlock` and `cellBlock` groups. When a two-column row holding a box loses its other column and unwraps onto the page, the unwrapped `cellContainer` remains valid in ProseMirror long enough for `PageRows.normalize` to upgrade it to a `container` node that can accept rows again.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> container: "Loaded on page or<br/>inside a page box"
  container --> cellContainer: "Moved into a column or<br/>wrapped into a new row"
  cellContainer --> container: "Moved to page root or<br/>unwrapped from a<br/>1-column row"
  container --> [*]: "Serialized as<br/>DataPageDocument<br/>container"
  cellContainer --> [*]: "Serialized as<br/>DataPageDocument<br/>container"
```

> *The split between `container` and `cellContainer` exists only inside ProseMirror; both read from and write back to the single stored `container` block type.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **container** | ProseMirror node for a callout box<sup> G2</sup> on the page root or inside another page-level box; may hold rows. |
> | **cellContainer** | ProseMirror node for a callout box<sup> G2</sup> inside a row column; restricted to cell-level blocks (no nested rows). |

`RowBlockAdapter` defines `RowNode` (`group: "pageBlock"`, `content: "column+"`, `isolating: true`, with `traits: { canBeWide: true }` marking rows as eligible to span wider than the text column on narrow pages) and `ColumnNode` (`content: "cellBlock+"`, `isolating: true`, `selectable: false`). Allowing `column+` instead of `column{2,}` in ProseMirror is intentional: intermediate edits (such as deleting one column of a two-column row) produce a temporary one-column row that `DataPageUpkeep` repairs immediately in the same transaction rather than causing ProseMirror to reject the deletion. Marking `ColumnNode` as `selectable: false` ensures keyboard and pointer selection always target either a block inside a column or the enclosing `row`, never a bare column.

### 4.2 RowBlock.module.css and ContainerBlock.module.css define the shared layout contract and 600 px stacking

The editor and future published-page reader share `RowBlock.module.css` and `ContainerBlock.module.css`, while editor-only spacing overrides live in `PageBody.module.css`.

In `RowBlock.module.css`, each column reads its width from the non-inheriting CSS custom property `--column-width` (out of `1200`, matching `DataPageDocument.WIDTH_UNITS`) and sizes itself with `flex: 0 0 calc((100% + var(--column-gap)) * var(--column-width) / 1200 - var(--column-gap))`. Because `@property --column-width` declares `inherits: false`, a column's width never leaks into nested elements. Two adjacent columns whose only children are headline numbers<sup> G6</sup> (`[data-page-gadget="number"]:only-child`) draw a 1 px vertical divider in the gap via a `::before` pseudo-element.

When the enclosing `DataPageFrame` CSS container (`container: page / inline-size`) is narrower than 600 px, `@container page (width < 600px)` switches `.rowBlock` to `flex-direction: column` with a 24 px vertical gap, hides the vertical number divider, and sets each column to `flex: none`. Stored column widths remain untouched.

Editor-only layout adjustments in `PageBody.module.css` apply only when `[aria-readonly="false"]` and `@container page (width >= 600px)`:

- Columns switch to `flex: var(--column-width) 0 0px` with an explicit `--column-gutter` capped at `min(56px, calc(75cqi / var(--column-gap-count)))`. That cap guarantees that even in dense imported rows (such as 8 or 12 columns), gutters never consume more than 75% of the row's inline width, leaving at least 25% for column content.
- `--column-gap-inset` reserves half the gutter (up to the 24 px `--block-grip-size`) as a dedicated lane for the inner block grip<sup> G1</sup> of columns after the first, while `--column-gap` takes the remainder for the column resize separator so the two controls do not overlap.
- When an individual column's `editor-column` container shrinks below 96 px, `[data-page-column-content]` enables horizontal scrolling and callout boxes<sup> G2</sup> collapse horizontal padding and stack their icon above the text so content stays within the column's hit bounds.

`ContainerBlock.module.css` styles the four offered box looks (`card`, `info`, `warning`, and unstyled `none`) plus `data-max-width` (`narrow` at 480 px, `normal` at 720 px). Both `info` and `warning` render an inline SVG mask icon in `::before` alongside a 7% tinted background so color is never the sole indicator.

### 4.3 PageRows.normalize and DataPageUpkeep repair one-column rows, column width totals, and unwrapped boxes

Because ProseMirror permits temporary one-column rows and arbitrary edits (typing, deleting, pasting, or cutting) can alter column counts or move a `cellContainer` onto the page, `DataPageUpkeep._repair` runs a fixed repair pipeline on every non-history transaction that changes the document.

**Structural fact.** A reviewer might assume that every structural repair runs only inside `BlockMoves`. Instead, `DataPageUpkeep` invokes `PageRows.normalize` inside a ProseMirror `appendTransaction` hook after every document-changing edit (other than undo/redo, which restores an already valid state). That means direct keyboard deletions inside a column, clipboard cuts, and `BlockMoves` all converge through the same normalizer inside the user's original undo step.

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 300}}}%%
flowchart TD
  S1["Step 1: _dropUsedHints<br/>clears hint attribute on blank<br/>lines that received text"]
  S2["Step 2: limitListDepth<br/>clamps nested lists to<br/>maximum allowed depth"]
  S3["Step 3: PageRows.normalize<br/>repairs 1-column rows, rescales widths<br/>to 1200, upgrades top-level<br/>cellContainer to container"]
  S4["Step 4: mapping.appendMapping<br/>tracks unchanged nodes<br/>across Steps 1 to 3"]
  S5["Step 5: _assignIds and _assignFilterIds<br/>keeps preserved node IDs first,<br/>assigns fresh UUIDs to<br/>missing or duplicate IDs"]

  S1 --> S2 --> S3 --> S4 --> S5
```

> *Appending `tr.mapping` after `PageRows.normalize` is what prevents unwrapped blocks from losing their original IDs during Step 5.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **cellContainer** | ProseMirror node for a callout box<sup> G2</sup> inside a column; upgraded back to `container` once unwrapped onto the page. |

#### Step 1. `_dropUsedHints`

Clears the `hint` attribute on any block that was blank before the edit and now has text, using the combined transaction `mapping`. Without it, placeholder hint text would linger on populated blocks after typing or pasting.

#### Step 2. `limitListDepth`

Flattens overly nested lists inside the appended transaction. It runs before `PageRows.normalize` so list repairs inside columns finish before row normalization maps positions.

#### Step 3. `PageRows.normalize`

Scans all `row` nodes outside other rows in reverse document order (last first, so unwrapping a later row never shifts earlier row positions) and applies `_repairRow`:

- If `row.childCount === 1`, checks `BlockFit.canLeaveCell(row.child(0))`. That check collects every `lockedBlock` inside the remaining column and runs `DataPageDocument.getStorageProblems` on a synthetic page holding each block at page root. If every locked block<sup> G8</sup> is valid at page root, `_unwrapRow` removes the `row` and `column` wrappers using `ReplaceAroundStep` and copies `row.attrs.spaceAbove` (extra vertical spacing above the row) onto the first unwrapped block if that block has no `spaceAbove` of its own. Otherwise (for example, a locked nested row that was only locked because it lived in a column), `_addBlankColumn` inserts a blank 600-unit column beside it and sets widths to `[600, 600]` so the locked block stays inside a column and the page remains storable.
- If `row.childCount >= 2` and the column widths do not sum to `1200`, calls `ColumnWidths.toFullRow` and updates only columns whose widths changed.

After all rows are repaired, `PageRows.normalize` scans `cellContainer` nodes reachable outside rows and changes their node type back to `container`. Without this pass, a callout<sup>G2</sup> unwrapped from a one-column row would still refuse rows dropped inside it.

#### Step 4. `mapping.appendMapping`

Appends `tr.mapping` from Steps 1 through 3 onto the transaction `mapping` built from the triggering user edits. Without this step, Step 5 would map old document positions into the pre-normalized document and treat blocks shifted by `_unwrapRow` as newly created nodes, replacing their stable block IDs with new UUIDs.

#### Step 5. `_assignIds` and `_assignFilterIds`

Maps each node with an `id` from `oldState.doc` forward through the updated `mapping` with mapping bias<sup> G9</sup> `+1` (so a position moves after content inserted at that exact offset rather than staying before it). Nodes whose mapped position still holds an equal node go into `preservedNodes` ahead of `otherNodes`, so when a block is duplicated or pasted, the original keeps its ID and only the copy gets a fresh UUID. `_assignFilterIds` applies the same uniqueness guarantee to filters attached to an individual gadget<sup>G5</sup> (`ownFilters`) against page-level filters and filters inside locked gadgets.

#### Property guaranteed: why a one-column row containing a locked block cannot corrupt storage

Suppose a converted page contains a two-column row where column 0 holds a paragraph and column 1 holds a `lockedBlock` wrapping a raw block that `DataPageDocument.getStorageProblems` rejects at page root. When the user deletes the paragraph in column 0, the block-removal step (`cutBlock`, §5.2) deletes column 0, leaving a 1-column row. In Step 3, `BlockFit.canLeaveCell` tests the locked block<sup> G8</sup> at page root, gets a non-empty problem list, and takes `_addBlankColumn` instead of `_unwrapRow`. The resulting row has two 600-unit columns (the locked block and a blank paragraph), keeping the locked block in a cell where `DataPageDocument.fromJson` round-trips it identically.

```mermaid
%%{init: {'layout': 'elk'}}%%
stateDiagram-v2
  [*] --> TwoOrMoreColumns: "Row created or loaded"
  TwoOrMoreColumns --> TwoOrMoreColumns: "Column resized or added<br/>(widths scaled to 1200)"
  TwoOrMoreColumns --> OneColumn: "Column emptied<br/>and deleted"
  OneColumn --> TwoOrMoreColumns: "canLeaveCell is false<br/>(blank 600-unit<br/>column added)"
  OneColumn --> UnwrappedBlocks: "canLeaveCell is true<br/>(ReplaceAroundStep)"
  UnwrappedBlocks --> [*]
```

> *A row never persists with one column: `PageRows.normalize` either unwraps it to plain blocks or adds a blank sibling column when locked content cannot move to the page root.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **`canLeaveCell`** | Check (`BlockFit.canLeaveCell`) confirming every locked block<sup> G8</sup> in the remaining column is valid at page root. |
> | **`ReplaceAroundStep`** | ProseMirror step that strips the `row` and `column` wrappers without deleting or remounting the child blocks inside. |

### 4.4 Deferring detached gadget cleanup to a microtask keeps live charts and maps mounted when moving a row

#### The Problem

When ProseMirror moves a block or a whole row to a new position, it tears down the old node views (calling `widgetHosts.detach`) and mounts new node views at the destination (calling `widgetHosts.attach`) within the same synchronous transaction dispatch.

Previously, `createWidgetHostRegistry` evicted the oldest parked host synchronously inside `_detach` whenever `parkedIds.size` exceeded `maxParkedHosts` (default `5`), and `_attach` always queued a subscriber emit. Moving a 6-column row containing six gadgets<sup>G5</sup> caused `_detach` to run six times before any `_attach` ran, immediately evicting the first gadget's live DOM element from the registry's off-screen holding container (the parking lot<sup> G10</sup>) and forcing its widget<sup>G14</sup> to remount from scratch.

#### The Solution

**File: `src/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry.ts`**

```typescript {5-7,16-19}
function _queueEmit(state: RegistryState): void {
  ...
  queueMicrotask(() => {
    state.isEmitQueued = false;
    if (_dropOldestParked({ state, maxParkedHosts: state.maxParkedHosts })) {
      state.snapshot = [...state.hosts.values()];
    }
    state.listeners.forEach((listener) => {
      listener();
    });
  });
}

function _attach(options: { ... }): HTMLElement {
  ...
  if (!host || !_isSameBlock({ before: host.block, after: block })) {
    state.hosts.set(block.id, { element, block });
    _queueEmit(state);
  }
  return element;
}
```

Moving `_dropOldestParked` into the `_queueEmit` microtask ensures every gadget<sup>G5</sup> in a moved row or box reattaches and removes its ID from `parkedIds` before any eviction runs; only gadgets that remain parked after the synchronous ProseMirror update finishes count toward `maxParkedHosts`. Guarding `_queueEmit` in `_attach` with `!_isSameBlock` also avoids notifying React subscribers when an unchanged gadget reattaches before its old view detaches (since `_detach` then sees the element already moved and returns early); when `_detach` runs first, `_detach` still calls `_queueEmit(state)`, so subscribers are still notified once the microtask flushes.

## 5. Atomic layout moves, width math, and height matching keep every arrangement one undo step

With editable row and box nodes and automatic upkeep in place (§4), this strand implements the framework-free layout operations under `src/views/DataPageView/layout/` that pointer drags, the block menu, and keyboard shortcuts all invoke.

### 5.1 ColumnWidths scales widths to 1200 units, preserves narrow imported columns, and computes quarter- and third-width snap positions

`ColumnWidths` owns every width calculation in integer units out of `1200` (`DataPageDocument.WIDTH_UNITS`).

**Largest-remainder scaling (`_scaleToTotal`).** Whenever columns are created (`makeEqual`), normalized (`toFullRow`), or shifted to make room for an inserted column (`withInsertedColumn`), `_scaleToTotal` computes exact floating-point shares, floors each share, sorts column indexes by fractional loss descending, and distributes the leftover integer units to the columns that lost the most. If a tiny column still rounds down to `0`, `_withoutZeros` raises every `0` to `1` and subtracts the total borrowed units from the widest column. This preserves exact integer totals (`sum === 1200`) and non-zero widths for every column, following the Hamilton largest-remainder apportionment method [1].

Worked example of `withInsertedColumn({ widths: [600, 600], index: 1 })`:

1. `insertedWidth = Math.round(1200 / (2 + 1)) = 400`.
2. `_scaleToTotal({ widths: [600, 600], total: 800 })` produces exact shares `[400, 400]`, leftover `0`.
3. Splicing `400` at index `1` yields `[400, 400, 400]`.

Worked example of uneven rounding (`_scaleToTotal({ widths: [1, 1, 1], total: 1000 })`):

1. Exact shares are `[333.333..., 333.333..., 333.333...]`, floors `[333, 333, 333]`, leftover `1`.
2. Index `0` receives the `+1`, yielding `[334, 333, 333]` (sum `1000`).

**Range limits for normal vs imported wide rows (`_getRange`).** Authors can build rows up to `MAX_ROW_COLUMNS = 6` columns, and each column in a row of up to 6 columns has a minimum width of `MIN_COLUMN_WIDTH = 120` (10% of the row). Imported rows from legacy dashboards can arrive with up to 12 columns (each narrower than 120 units). To keep those columns resizable without locking them out or forcing sudden jumps, `_getRange` lowers the minimum to `Math.max(1, Math.floor(1200 / (2 * widths.length)))` whenever `widths.length > 6`, and clamps `min = start + Math.min(minimum, width)` and `max = end - Math.min(minimum, nextWidth)` so a column that started narrower than the floor can stay at its current width while still moving outward.

**Snap stops<sup> G12</sup> (`getSnapPoints`, `getSnappedBoundary`, `getNextStop`).** For a gap between columns `index` and `index + 1`, `getSnapPoints` collects the row-level fractions (`300`, `400`, `600`, `800`, `900`, representing quarters and thirds) plus the midpoint `Math.round((start + end) / 2)` where those two adjacent columns are equal, filters to `[min, max]`, and sorts ascending. During pointer dragging, `getSnappedBoundary` caps the snap radius at `Math.min(snapDistance, (max - min) / 8)` so very narrow column pairs still retain continuous movement between stops, and returns the nearest stop (or disables snapping when `snapDistance === 0` because `Alt` is held).

### 5.2 BlockMoves places before cutting and wraps rows with ReplaceAroundStep so live gadgets stay mounted

Every arrangement operation (dropping a dragged block, **Move up** / **Move down**, **Move left** / **Move right**, **Put beside the block above**, **Duplicate**, and **Delete**) routes through `BlockMoves` and mutates one ProseMirror `Transaction`.

**Pre-flight validation (`_checkMove`).** Every placement targets one of three `BlockDropTarget` shapes: `insert` (between two blocks in a stack), `besideBlock` (beside a top-level block to wrap both in a new row), or `besideColumn` (as a new or reordered column inside an existing row). Before modifying a transaction, `_checkMove` rejects moving a node inside itself (`targetPosition > from && targetPosition < from + node.nodeSize`), returns `"same"` for no-op placements (such as inserting right before or right after the block's current range, or reordering a sole column to its own index or `ownIndex + 1`), and delegates structural compatibility to `_getFittedBlock` and `BlockFit.fitBlock`:

- A `lockedBlock` cannot move from the page into a column or `cellContainer` because its unknown inner contents may not be legal in a cell; a `lockedBlock` already inside a cell cannot move to the page unless `BlockFit.canLeaveCell` passes `DataPageDocument.getStorageProblems`.
- A `container` moved into a column is recursively converted into a `cellContainer` only if every child inside it fits in a cell (so a callout<sup>G2</sup> containing a row cannot be dropped into a column).
- `besideColumn` rejects adding a new column when `row.childCount >= MAX_ROW_COLUMNS` (6), unless the dragged block is the sole child of an existing column in that same row (reordering an existing column does not increase the column count).

**Why `placeBlock` runs before `cutBlock` and `PageRows.wrapBeside` uses `ReplaceAroundStep`.**

**File: `src/views/DataPageView/layout/BlockMoves/BlockMoves.ts`**

```typescript {10-13,17-21}
function _moveBlock(
  tr: Transaction,
  options: Readonly<{ from: number; target: BlockDropTarget }>,
): boolean {
  ...
  if (
    target.type === "besideColumn" &&
    _getOwnColumnIndex(move) !== undefined
  ) {
    const landed = PageRows.moveColumn(tr, {
      ...target,
      from: tr.doc.resolve(from).before(),
    });
    _select({ tr, position: landed });
    return true;
  }
  const landed = placeBlock(tr, { target, node: _getFittedBlock(move)! });
  const placedMap = tr.mapping.maps.length;
  cutBlock(tr, tr.mapping.slice(firstMap).map(from));
  PageRows.normalize(tr);
  _select({ tr, position: tr.mapping.slice(placedMap).map(landed) });
  return true;
}
```

Three design properties depend on this ordering:

1. **Same-row column reorder preserves column widths.** When a sole block in column `i` of a row drops beside column `j` of the same row, `PageRows.moveColumn` inserts the whole `column` node (carrying its existing `width` and `id`) and deletes the old copy, bypassing `insertColumn`'s equal-share rescaling and avoiding an unnecessary unwrap.
2. **Stationary blocks stay mounted during `wrapBeside`.** When block B drops beside stationary block A, `PageRows.wrapBeside` wraps A in a new `row` and two `column` nodes using `ReplaceAroundStep` rather than deleting A and re-inserting it. ProseMirror keeps A's DOM node and any live gadget<sup>G5</sup> inside A mounted throughout the transaction.
3. **Placing before cutting keeps target positions valid.** Computing `target` positions against `tr.doc` before `cutBlock` runs means `placeBlock` never has to adjust `target` for a deleted column or unwrapped row above it; afterwards, `tr.mapping.slice(firstMap).map(from)` locates the original block reliably for `cutBlock`, and `tr.mapping.slice(placedMap).map(landed)` locates the placed block for `NodeSelection` even if `PageRows.normalize` unwrapped an emptied row above it.

**Vertical and sideways keyboard stepping.** `moveBlockVertically` steps into an adjacent `container` or `cellContainer` when the block fits inside it (passing over rows because **Put beside** enters a row), and steps out past the enclosing box or row when reaching the first or last child. `moveBlockSideways` moves the block to the bottom of the adjacent column in reading order (`"before"` or `"after"`), even when the block is inside a `cellContainer` in that column (leaving the box behind).

### 5.3 RowHeights levels unresized adjacent gadgets when blocks move side by side or fill an empty column

Whenever a gadget<sup>G5</sup> lands beside another block in a row (`placeBlock` for `besideBlock` or `besideColumn`), or replaces the sole blank paragraph of an empty column (`fillOpenSpot`, called by both `placeBlock` and `insertDataPageBlock`), `RowHeights` aligns heights without ever shrinking a block or overriding a user-chosen height:

- `getBlockHeights` reads a gadget's<sup>G5</sup> visible height as `node.attrs.height ?? defaultHeight` from `GadgetViews.get(node.attrs.kind)` (falling back to `{ defaultHeight: 160, minHeight: 80 }` for unknown kinds).
- `RowHeights.getNeighbors` inspects only the immediately adjacent column(s) (`columnIndex - 1` and `columnIndex`, or `columnIndex - 1` and `columnIndex + 1` for `fillOpenSpot`) and includes a column only if it holds a single block other than the block being moved (`_findOnlyBlock`). Stacked columns with two or more blocks do not participate.
- `RowHeights.grow` skips any gadget<sup>G5</sup> whose `GadgetViews` entry is absent (unknown gadget kinds) or sets `keepsHeight: true` (for example headline numbers<sup> G6</sup>, planned in a later milestone, §11). Otherwise, if the tallest neighbor exceeds the added gadget's visible height, the added gadget gets `attrs.height = tallest`. When `insertDataPageBlock` fills an open spot (`preserveHeight: true`), a template block that already carries an explicit `attrs.height` keeps its own height.
- `RowHeights.growOthers` walks every column of the row after placement: any sole-column gadget<sup>G5</sup> whose `attrs.height === null` (still at its default height), with a known `GadgetViews` entry, and without `keepsHeight: true` grows to match the newly added taller gadget via `setBlockAttributes`. Any neighbor with a previously saved `attrs.height` stays untouched.

Worked example (using the `chart` and `map` gadget<sup>G5</sup> kinds mocked in `SizedGadgets.ts`, since real chart and map views arrive in M07): a row has an unresized chart (`defaultHeight: 320`, `attrs.height: null`) in column 0 and an empty paragraph in column 1. An author inserts a map (`defaultHeight: 420`, `attrs.height: null`) into column 1 via `/`. `fillOpenSpot` replaces the empty paragraph with the map (420 px) and `RowHeights.growOthers` sets column 0's chart to `height: 420` in the same transaction. One undo removes the map and restores column 0's chart to `height: null`.

### 5.4 BlockAttributeStep maps attribute changes past preceding inserts so undo survives AddLine edits

Every module that writes block or column sizing or styling attributes (`PageRows`, `RowHeights`, `LayoutStyles`, `SizeActions`, `BoxActions`, `BoxNodeView`) calls `setBlockAttributes` instead of ProseMirror's built-in `tr.setNodeAttribute` (internal upkeep and gadget<sup>G5</sup>-data writes in `DataPageUpkeep`, `splitDataPageBlock`, `updateGadgetBlock`, and `addLineHistory` still use `tr.setNodeAttribute`).

**File: `src/views/DataPageView/layout/setBlockAttributes/setBlockAttributes.ts`**

```typescript {2-5}
class BlockAttributeStep extends AttrStep {
  override map(mapping: Mappable): BlockAttributeStep | null {
    const { pos, deleted } = mapping.mapResult(this.pos, 1);
    return deleted ? null : new BlockAttributeStep(pos, this.attr, this.value);
  }
  ...
}
```

ProseMirror's standard `AttrStep.map` maps `this.pos` with default mapping bias<sup> G9</sup> `-1`, which keeps a position before content inserted at that exact offset. When an author resizes a gadget<sup>G5</sup> at position `P` and then clicks the `+` handle on the block above it, `AddLine.open` inserts a temporary non-history paragraph at `P` (directly before the resized gadget). With bias `-1`, the history stack maps the recorded `AttrStep` to stay before the temporary paragraph instead of moving forward with the gadget; when `AddLine` closes or turns into a real block, undoing the resize targets the wrong node or fails. Overriding `map` with mapping bias `1` shifts the position past preceding insertions, keeping `BlockAttributeStep` pinned to the start of the resized node.

## 6. Pointer dragging and live resize previews separate viewport hit-testing from document commits

This strand connects the browser viewport to the pure layout layer (§5). Pointer gestures measure live DOM boxes, draw previews without touching the ProseMirror document, and commit one undoable transaction on release.

### 6.1 PageMeasure and findDropTarget resolve drop zones across rows, boxes, RTL layouts, and stacked columns

During a block drag, `PageMeasure.measurePage` walks `view.state.doc` once per pointer move (and after each edge-scroll frame) to produce a tree of viewport rectangles: each `StackBox` is a vertical stack of blocks (the page, a column, or a box interior, with `canHoldRows: false` on columns and `cellContainer` boxes), and each `LineBox` is one child block, row, or box inside a stack (`kind: "block" | "row" | "box"`).

`findDropTarget` takes that measured tree, the pointer coordinates, `PageMeasure.getPageDirection(view)` (`"ltr"` or `"rtl"`), and a `checkMove` callback backed by `BlockMoves.checkMove`. All horizontal checks convert screen `x` to logical inline distance from the reading-start edge via `LogicalAxis.getInlineOffset`, so one hit-test implementation handles both LTR and Arabic RTL pages.

**Branching precedence inside `_findInLine`.** A naive hit-tester would treat rows and boxes the same way, causing either callout<sup>G2</sup> interiors to be unreachable or row column sides to be swallowed by inner blocks. `findDropTarget` deliberately inverts precedence between rows and boxes:

```mermaid
%%{init: {'layout': 'elk', 'themeVariables': {'fontSize': '22px'}}}%%
flowchart TD
  Start["Pointer vertically inside a LineBox"]
  Kind{"LineBox<br/>kind?"}
  PlainBeside["Plain block: check _findBeside<br/>(28% side zone, max 120px,<br/>+48px outer reach)"]
  RowWithin{"Row: pointer y<br/>inside top+10px ..<br/>bottom-10px?"}
  RowBeside["Row: check _findBeside first<br/>(disabled when columns<br/>are stacked)"]
  RowInside["Row: recurse into nearest<br/>column StackBox"]
  BoxWithin{"Box: pointer inside<br/>box x AND top+10px<br/>.. bottom-10px?"}
  BoxInside["Box: recurse into box<br/>StackBox first"]
  BoxBeside["Box: fall back to<br/>_findBeside outside box"]
  Edge["Compute above/below<br/>_findBetween edge target"]
  StayFallback{"Edge is 'stay' AND<br/>row AND pointer<br/>inside row rect?"}
  Return["Return BlockDrop<br/>(target + 3px indicator)<br/>or undefined"]

  Start --> Kind
  Kind -->|"plain block"| PlainBeside
  PlainBeside -->|"no match"| Edge
  Kind -->|"row"| RowWithin
  RowWithin -->|"yes"| RowBeside
  RowWithin -->|"no (in 10px<br/>edge band)"| Edge
  RowBeside -->|"no match"| RowInside
  RowInside -->|"no match"| Edge
  Kind -->|"box"| BoxWithin
  BoxWithin -->|"yes"| BoxInside
  BoxWithin -->|"no (outer margin<br/>or 10px band)"| BoxBeside
  BoxInside -->|"no match"| BoxBeside
  BoxBeside -->|"no match"| Edge
  Edge --> StayFallback
  StayFallback -->|"yes"| RowInside
  StayFallback -->|"no"| Return
```

> *In a row, dropping beside a column takes priority over dropping inside it; in a box, dropping inside the box takes priority over putting a block beside the box.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **LineBox** | One measured block, row, or callout box<sup> G2</sup> inside a vertical stack. |
> | **StackBox** | A vertical stack of blocks: the page, one column of a row, or the interior of a callout box<sup> G2</sup>. |
> | **`_findBeside`** | Checks the side drop zones of a block or column (28% of width, capped at 120 px, extending 48 px into the outer margin). |
> | **`_findBetween`** | Computes a horizontal drop line above or below a `LineBox`. |
> | **`'stay'`** | Result returned when `BlockMoves.checkMove` reports `"same"` (dropping here changes nothing). |
> | **BlockDrop** | Pair of a `BlockDropTarget` and the 3 px drop indicator<sup> G4</sup> rectangle to draw in `PageOverlays`. |

Two boundary cases govern stacked rows and row edges:

- **Stacked rows (< 600 px).** `_isStacked` checks whether column 1's `rect.top >= column 0's rect.bottom`. When true, `_findBeside` returns `undefined`, preventing side-by-side column creation by drag while columns are visually stacked vertically.
- **Row-edge `"stay"` fallback.** If an author drags a block inside a column near the top or bottom 10 px band of its own row, `_isWithin` is false, so `_findBetween` tries inserting above or below the row. If `checkMove` reports `"same"` (which `_toFound` translates to `"stay"` because the dragged block is a sole block or top/bottom neighbor where outer insertion is a no-op) while the pointer is still inside `line.rect`, `_findInLine` falls back to `_findInStack` on the nearest column so the author can still reorder within the column.

`findBlockAtPoint` reuses the same `PageMeasure.measurePage` tree for hover handle tracking (`useBlockHandles`), extending horizontal hit detection by `GRIP_REACH_PX = 26` before each column or box so moving the mouse onto an inner grip<sup>G1</sup> never dismisses it.

### 6.2 trackPointer, startBlockDrag, and scrollNearEdges manage drag thresholds, stale edits, and edge scrolling

Every pointer drag (block move, column gap<sup> G3</sup> resize, gadget<sup>G5</sup> height resize, and space-above drag) shares `trackPointer`, which appends a full-viewport transparent shield (`position: fixed; inset: 0; z-index: 10000; touch-action: none`) with the active cursor and attaches capture-phase window listeners filtered to the originating `event.pointerId`. Using a fixed shield guarantees that embedded iframes, map canvases, or hover states never steal pointer events or flash cursor flicker, and checking `pointerId` prevents a second touch point from terminating an active gesture.

```mermaid
%%{init: {'layout': 'elk'}}%%
stateDiagram-v2
  [*] --> Pressed: "Left pointerdown on grip<br/>or resize handle"
  Pressed --> ClickMenu: "pointerup before 4px<br/>threshold (block grip only)"
  Pressed --> Canceled: "Escape, pointercancel,<br/>window blur, or stale"
  Pressed --> ActiveDrag: "Moved >= 4px (block) or<br/>first pointermove (resize)"
  ActiveDrag --> ActiveDrag: "pointermove or<br/>edge-scroll RAF tick<br/>updates preview"
  ActiveDrag --> Committed: "Matching pointerup and not stale<br/>(one closeHistory tx + view.focus)"
  ActiveDrag --> Canceled: "Escape, pointercancel,<br/>window blur, or<br/>doc/editability changed"
  ClickMenu --> [*]
  Committed --> [*]
  Canceled --> [*]
```

> *Any external document change, read-only switch, or view destruction sets `isStale()` and cancels the gesture before a stale position can be committed.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **RAF tick** | One `requestAnimationFrame` callback from `scrollNearEdges` while dragging near a viewport edge. |
> | **closeHistory tx** | A single ProseMirror transaction sealed with `closeHistory` so the gesture is one undo step. |
> | **view.focus** | Restores editor focus after drop so `Cmd+Z` / `Ctrl+Z` works immediately. |
> | **`isStale()`** | Guard that returns true if the document changed, editability turned off, or the view was destroyed mid-drag. |

Before a drag starts, `createPageInteractions.pressGrip` and `startLayoutDrag` both call `BoxNodeView.commitFocusedTitle(view)` (flushing and blurring any edited legacy box title<sup> G7</sup> as its own undo step before capturing `startDoc`). `pressGrip` also closes any open `AddLine` and maps `position` through the close mapping so moving a block around a temporary slash line never corrupts history.

Once a block drag crosses `DRAG_THRESHOLD_PX = 4`, `startBlockDrag` starts `scrollNearEdges`, which runs a `requestAnimationFrame` loop scrolling the nearest vertical scroll ancestor whenever the pointer is within `56 px` of its top or bottom edge (up to `14 px` per frame) and invokes `refresh()` after each scroll delta so viewport drop targets stay aligned with the scrolled page. On drop, `_dropBlock` dispatches `closeHistory(tr)` and calls `view.focus()` so `Cmd/Ctrl+Z` works immediately even if the dragged handle unmounted.

### 6.3 LayoutStyles decorations preview column-width, gadget-height, and vertical-spacing drags before one commit

`LayoutStyles` installs a ProseMirror plugin that walks `doc.descendants` and attaches `Decoration.node` inline styles to every block and column (`--column-width` for `column`; `--block-space-above`, `--block-height`, and `text-align` for blocks). When a resize handle calls `LayoutStyles.preview(view, changes)`, the plugin merges `preview` attributes over `node.attrs` in a non-history transaction (`addToHistory: false`). On release, `startLayoutDrag` calls `LayoutStyles.commit(view, { changes })`, which writes the attributes via `setBlockAttributes`, clears `preview`, and dispatches with `closeHistory` (or `joinUndoBurst` for repeated keyboard steps).

Three resize controls feed `LayoutStyles`:

- **`ColumnGap`** (column resize): Measures total pixel width of all `:scope > [data-page-column]` elements to compute `unitsPerPixel = 1200 / contentWidth`, converts pointer delta through `inlineDirection` (`-1` in RTL, `1` in LTR), snaps within `SNAP_PX = 10` (disabled when `Alt` is held), shows the fraction/percent badge (`"2/3 and 1/3"`) and 1 px vertical guide in `PageOverlays`, and commits via `BlockSizes.getGapChanges`. On keyboard `ArrowLeft`/`ArrowRight` (with `Shift` for `1% = 12` units, without `Shift` for next stop), commits with `burst: "gap-${rowPosition}-${index}"` so rapid key presses collapse into one undo step.
- **`startHeightDrag`** (gadget<sup>G5</sup> bottom handle): Passes `height + delta.y` through `BlockSizes.getHeightChanges`, clamped at `minHeight`.
- **`SpaceHandle`** (centered bar above top-level blocks): Passes `spaceAbove + delta.y` through `BlockSizes.getSpaceChanges`, clamped to `[0, 400]` px (stored as `null` when `0`; `SpaceHandle` renders only above top-level blocks, while `BlockSizes.getSpaceChanges` also redirects the first block of a column to its enclosing `row` when called from the block menu).

### 6.4 Node views draw column resize gaps, imported box titles, and selection outlines without native browser drag

`createDataPageNodeViews` wires four custom DOM node views (`createRowNodeView`, `ColumnNodeView`, `BoxNodeView` for both `container` and `cellContainer`, and `createGadgetNodeView`, alongside React-rendered `LockedBlockNodeView`); the three selectable views (`createRowNodeView`, `BoxNodeView`, and `createGadgetNodeView`) share `createSelectionMark`, while `ColumnNodeView` does not because `ColumnNode` is `selectable: false`:

- **`createSelectionMark`** implements `selectNode` and `deselectNode` by toggling `.ProseMirror-selectednode` directly without letting ProseMirror set `draggable="true"` on the element. Without it, selecting a row, box, or gadget<sup>G5</sup> enables native HTML5 drag, which intercepts pointer drags on embedded maps and column gaps<sup> G3</sup>.
- **`createRowNodeView`** renders `.rowBlock`, sets `data-tile-id` (to the row's block `id`) and `--column-gap-count`, and calls `ColumnNodeView.refreshRowGaps(dom)` on every `update`. Refreshing every direct child column's gap describer is required because inserting or resizing one column changes the percentage boundary (`aria-valuenow` / `aria-valuetext`) of sibling gaps whose own column node attributes did not change.
- **`ColumnNodeView`** renders the `.rowBlockColumn` wrapper, the interactive `.columnGap` element (`role="separator"`, `aria-orientation="vertical"` [2]), and `.rowBlockStack` (`contentDOM`). Gap ARIA updates are debounced in a microtask via `_createGapDescriber` and guarded against destroyed views. Pressing `Escape` while focused on a column gap<sup> G3</sup> selects the enclosing `row`.
- **`BoxNodeView`** renders `.containerBlock`, sets `data-surface` and `data-max-width`, and includes a hidden `<input>` for legacy box titles<sup> G7</sup> (`title.hidden = node.attrs.title === null`). Editing and blurring or pressing Enter commits via `setBlockAttributes` with `closeHistory`; clearing the text stores `null` and hides the field (until undone). `BoxNodeView.commitFocusedTitle` exposes a module-level `WeakMap` lookup so drags flush pending title edits first.
- **`createGadgetNodeView`** adds the `.gadgetHeightHandle` (`createDragHandle`) at the bottom edge of the gadget<sup>G5</sup> and exposes `--usual-height` from `GadgetViews` so CSS falls back to `var(--block-height, var(--usual-height, auto))`.

## 7. Block actions, keyboard shortcuts, and clipboard guards provide non-pointer parity and protect nested content

This strand gives keyboard and screen-reader users full parity with every drag and resize gesture (§6), protects nested rows and boxes during copy/paste/cut, lets authors write above a leading row or box, and enforces read-only mode.

### 7.1 BlockActions and BlockActionRunner share layout mutations, caret restoration, and live-region announcements

`BlockActions.all` aggregates five ordered groups (`move`, `size`, `arrange`, `look`, `block`) from `MoveActions`, `SizeActions`, `BoxActions`, and common `duplicate`/`delete` actions.

- **Speculative enabled state (`createBlockAction`).** Every action item (all items except the callout<sup>G2</sup> **Look** radio choices below) computes its `"enabled"` vs `"disabled"` state by running `action.apply(context.state.tr, context)` on an undispatched throwaway transaction. Menu items can therefore never advertise an action that would silently do nothing (such as **Move left** on the leftmost column, **Put beside the block above** on a 6-column row, or **Duplicate** on a row containing a locked block<sup> G8</sup>).
- **Screen-direction sideways moves (`MoveActions`).** **Move left** and **Move right** inspect `document.documentElement.dir === "rtl"` so **Move left** always moves toward the left side of the screen (passing `side: "after"` in RTL and `"before"` in LTR).
- **Repeatable menu UX (`BlockMenuItem` and `BlockActionRunner`).** `_selectBlockMenuItem` passes `keepMenuOpen: true` on every menu action (tagging transactions with `BLOCK_MENU_META` so `createArrangeKeys`'s auto-close plugin does not close the menu before Mantine handles the click), while Mantine's `closeMenuOnClick={false}` keeps the menu open specifically for repeatable actions (`Move up/down/left/right`, `Wider`/`Narrower`, `Taller`/`Shorter`, `More/Less space above`) and checkable `isOn` actions (`Look` choices). Repeatable actions use `aria-disabled` instead of HTML `disabled` when hitting a limit so keyboard focus stays in the menu instead of jumping out. If a repeatable action disappears completely after running (for example **Move left** is removed if moving out of a row unwraps the row), `_selectBlockMenuItem` closes the menu and restores focus to `editor.view`.
- **Caret restoration and announcements (`BlockActionRunner`).** When a `move` action runs while the author has a `TextSelection` (for example `Alt+Shift+ArrowUp` while typing in a paragraph), `_restoreTextSelection` shifts `anchor` and `head` by `movedTo - context.position` so the caret stays at the exact character offset inside the moved paragraph instead of collapsing to a `NodeSelection`. Afterwards, `_announceAction` pushes a localized status string (`Column 2 of 3, block 1 of 2`, `In the callout, block 1 of 1`, `Column width 50%`, `Height 240 pixels`, etc.) into `createPageInteractions`'s `announce` callback, which `PageOverlays` renders inside `<VisuallyHidden role="status">` keyed by an incrementing `id` so repeated announcements re-trigger assistive technology.
- **Box looks (`BoxActions`).** Offers four `isChoice: true` radio items (**Info**, **Warning**, **Card**, **Plain**), plus two `isOnlyKept: true` entries (**Light background** for `subtle`, **Gray background** for `neutral`) that appear only on imported boxes already carrying those surfaces.

### 7.2 createBlockSelectionKeys and createArrangeKeys wire Escape outward stepping, Alt+Shift moves, and menu keys

Keyboard navigation composes two extensions with deliberate priority ordering:

- `createBlockSelectionKeys` (`PRIORITY = 10`, running after open menus and toolbars) handles `Escape`: from a text caret it selects the enclosing block (`getDataPageBlockPosition`); pressing `Escape` again on a `NodeSelection` calls `_getOuterPosition`, stepping up to the enclosing `box` or `row` (jumping past `column` at `$from.depth - 1`). Once a whole `row` or `box` is selected, `BlockGuards._editText` treats layout containers as non-text so `Enter` falls through to `_startTextBelow` and inserts a new paragraph below the row or box.
- `createArrangeKeys` (`PRIORITY = 900`, running before default browser text shortcuts) binds:
  - `Alt-Shift-ArrowUp` and `Alt-Shift-ArrowDown` (Option+Shift on macOS) to `moveUp` and `moveDown`, returning `true` even at page edges so the keys never fall back to selecting text. When the caret is inside the only child of a box (`_getOutermostSingleBox`), the shortcut moves the outermost single-child box rather than ejecting its only paragraph.
  - Menu keys (`_isMenuKey`): `Cmd+/` or `Ctrl+/` without `Shift` or `Alt` works anywhere; `Shift+F10` and `ContextMenu` open the block menu only when a `NodeSelection` is active, preserving the browser's native spellcheck context menu while typing in text.
  - Its ProseMirror plugin closes an open `BlockMenu` on `Escape` or on any document/selection change not tagged as a `BlockActionRunner` or `AddLine` temporary transaction.

### 7.3 cleanPastedHtml, BlockGuards, and PageStartPaste keep nested layouts safe on paste and let authors write above a leading row or box

Supporting nested columns and boxes introduces five clipboard and page-start failure modes that this strand closes:

1. **Partial column/box HTML wrappers (`cleanPastedHtml._unwrapOpenLayout`).** When an author copies text from inside a column or callout<sup>G2</sup>, ProseMirror serializes `data-pm-slice="openStart openEnd ..."` on the outermost `[data-page-column]` or `[data-page-box]` wrapper. `_unwrapOpenLayout` strips `Math.min(openStart, openEnd)` single-child layout wrappers so pasting copied text does not paste unwanted nested callouts. Copying a whole box (`data-pm-slice="0 0 []"`) has `Math.min(openStart, openEnd) === 0` and keeps its box wrapper intact.
2. **Pasting a row or page-only container inside a column (`BlockGuards` + `isTooWideForCell`).** `isTooWideForCell` inspects the nearest `isolating` ancestor of `selection.$from` and `selection.$to`. If the pasted slice contains a top-level block legal in `doc` that the isolating cell rejects (such as a `row` pasted inside a `column`), `_pasteBelow` inserts a blank paragraph at `$to.after(1)` (below the enclosing top-level row or box) and replaces the slice into it, leaving the column intact.
3. **Cutting rows or boxes with locked content (`BlockGuards._copyInsteadOfCut`).** Cutting a normal row or callout<sup>G2</sup> works as usual and is undoable. If the selected row or box contains any `lockedBlock`, `_copyInsteadOfCut` prevents deletion, copies its clipboard serialization, notifies `Copied. It stays here until you delete it.`, and leaves the block in place because locked blocks<sup> G8</sup> cannot round-trip through HTML paste.
4. **Deleting the only blank line in a column or box (`BlockGuards._isAloneAndBlank`).** Pressing `Backspace` or `Delete` in a blank paragraph that is the sole child of an isolating `column` or `box` routes to `removeDataPageBlock` (deleting the empty column, or replacing the sole paragraph inside a box with a fresh blank line so the box stays intact) instead of merging across isolating boundaries.
5. **Writing or pasting above a leading row, box, or gadget<sup>G5</sup> (`PageHeader`, `OpeningLineInput`, `PageStartPaste`).** Whenever the page is editable and the input is closed, `PageHeader` renders a focusable `"Write above the first block"` button; clicking it focuses the editor start if the first block is an empty paragraph and otherwise mounts `OpeningLineInput` without mutating the document. Pressing `Enter` or `ArrowDown` at the end of `PageTitle` calls `enterBody`, which checks `Selection.atStart(doc) instanceof TextSelection`: it mounts `OpeningLineInput` when the first selectable leaf is an atom such as a gadget or locked block<sup> G8</sup>, whereas for a leading row or box starting with text it moves focus into that text. Typing in `OpeningLineInput` inserts paragraph(s) at position `0` in one `closeHistory` transaction; pasting calls `PageStartPaste.pasteAtPageStart`, which temporarily selects node `0` so ProseMirror parses clipboard HTML/text in page-root context, marks the `ClipboardEvent` in a `WeakSet`, and intercepts `handlePaste` in `BlockGuards` to dispatch `replaceRange(0, 0, slice)` as one undoable paste step.

### 7.4 DataPageEditability hides controls and blocks gestures when a page is read-only

`useDataPageEditor` initializes `view.editable` from `!isReadOnly` at mount (passing no dependency array to `useEditor`), and `DataPageEditability` observes dynamic `view.editable` changes triggered by `editor.setEditable(...)` or `view.setProps({ editable })` without modifying `view.state.doc`. Because ProseMirror does not automatically call `update()` on mounted node views when only `view.editable` changes, `DataPageEditability` installs a lightweight plugin whose `view.update` hook compares `view.editable` against its cached state in a `WeakMap` and notifies subscribed node views.

- `ColumnNodeView`, `BoxNodeView`, and `createGadgetNodeView` subscribe on mount and unsubscribe on `destroy`, hiding column gaps<sup> G3</sup> (and setting `tabIndex = -1`), setting box titles `readOnly`, and hiding gadget<sup>G5</sup> bottom height handles immediately when editing turns off.
- `PageBody` omits `BlockHandles`, `TextToolbar`, `BlockMenu`, `PageOverlays`, `BlankPageChoices` (the one-click starter buttons shown on an empty page), and the bottom click-to-write region when `isReadOnly` is true, while `PageHeader` omits the opening-line button and `OpeningLineInput`.
- Gesture entry points (`startBlockDrag`, `startLayoutDrag`, `ColumnGap.startDrag`, `ColumnGap.moveByKey`, `BoxNodeView._createTitle`) also guard on `view.editable` directly so programmatic or stale DOM events cannot mutate a read-only page.

## 8. Translations and documentation updates shipping on this branch

This section covers the localization catalogs and documentation files included on the branch independently of the runtime code in §§4 to 7.

- **Locale catalogs (`src/i18n/locales/*/messages.po` and compiled `messages.ts`).** Adds extracted messages and translations across all eight locales (`en`, `ar`, `es`, `fr`, `pt`, `sw`, `zh-Hans`, `zh-Hant`) for the block menu labels, drag grip<sup>G1</sup> tooltips, column-gap ARIA descriptions, screen-reader move/size announcements, callout<sup>G2</sup>/warning add-menu keywords, and the opening-line prompt.
- **Design spec additions (`docs/specs/2026-12-25-data-pages-design.md`).** Adds two decision rows to the master design specification: `R1` (scheduling text alignment and quote attribution controls for a later milestone, `M19`) and `PX104` (scheduling the 13 known typing and list faults from the previous milestone, `M05`, before the first round of user testing, `S1`).

## 9. Interface changes

Live browser screenshots were not captured because the shared local Supabase stack's functions returned HTTP 503. The wireframes below show every new or changed surface and its layout controls.

### 9.1 Block handles, space-above bar, column gap separator, and gadget height handle

```text
  PageHeader:  [ Page title ]
               [ Write above the first block ]   <-- (A) focusable strip; opens OpeningLineInput
                                                         without adding a document node
                     [ ======= ]                 <-- (B) SpaceHandle (40px bar, drag 0..400px)
  (+) [::]     +-----------------------------+   <-- (C) LineHandles: "+" (hidden <= 720px) + grip
               |  Plain paragraph block      |           shifted outward (data-outside) for rows/boxes
               +-----------------------------+

  (+) [::]     +--------------------+   |   +--------------------+
               | [::] Chart gadget  |   |   | [::] Callout (info)|   <-- (D) Inner BlockGrip
               |                    |  (E)  |  (i) Text inside   |           clamped to gutter lane
               |     [ ======= ]    |   |   |      callout       |
               +--------------------+   |   +--------------------+
                        ^               ^
                       (F)             (E)

  Key:
  (A) PageHeader opening-line button ("Write above the first block"); always rendered while editable,
      mounting OpeningLineInput on click when the first block is not an empty paragraph (Enter or
      ArrowDown from PageTitle also mounts it when the first selectable leaf is a non-text atom).
  (B) SpaceHandle: centered 40px drag handle above top-level blocks; sets spaceAbove on that block
      (block-menu spacing actions on the first block of a column redirect to the enclosing row).
  (C) LineHandles: margin "+" (Add below) and BlockGrip for top-level blocks; offset outward by 24px
      (18px <= 720px) when the block is a row or box so inner grips stay reachable.
  (D) Inner BlockGrip: shown on hover or selection of a block inside a column or box; width shrinks to
      fit --column-gap-inset in dense multi-column rows.
  (E) ColumnNodeView gap separator: role="separator", hidden on first column, read-only, and < 600px;
      shows 1px hover line and 3px focus-visible bar; Arrow keys jump stops, Shift+Arrow moves 1%.
  (F) Gadget height handle: centered 40px bar on bottom edge of gadget; drags height down to minHeight.
```

### 9.2 Live drag preview, column width resize badge, and grouped block menu

```text
  During block drag (PageOverlays):           During column gap resize (PageOverlays):

  +------------------+  |  +-----------+                 [ 2/3 and 1/3 ]  <-- (I) Size badge
  | (faded source)   |  |  |  Target   |      +--------------------+ | +----------+
  +------------------+  |  |  column   |      |  Column 1          | | | Column 2 |
                       (G) +-----------+      +--------------------+ | +----------+
             [ icon  Cases by county ]                               ^
                         ^                                          (J) 1px snap guide
                        (H)

  BlockMenu (anchored at selected block):     Callout looks (ContainerBlock.module.css):
  +-----------------------------------+       +--------------------------------------+
  | ^ Move up             Alt+Shift+^ |       | (i) Info: 7% info tint + info icon   |
  | v Move down           Alt+Shift+v |       +--------------------------------------+
  | <- Move left                      |       +--------------------------------------+
  | -> Move right                     |       | /!\ Warning: 7% amber tint + alert   |
  | [] Put beside the block above     |       +--------------------------------------+
  |-----------------------------------|       +--------------------------------------+
  | <-> Wider / >< Narrower           |       | Card: raised surface + 1px border    |
  | ^v Taller / v^ Shorter            |       +--------------------------------------+
  | v  More / ^ Less space above      |       | Plain: unstyled container            |
  |-----------------------------------|       +--------------------------------------+
  | || Make columns equal             |       (Legacy imported boxes with a title also
  |-----------------------------------|        show a single-line title input at top.)
  | Look                              |
  | (o) Info  ( ) Warning             |
  | ( ) Card  ( ) Plain               |
  |-----------------------------------|
  | [] Duplicate                      |
  | [x] Delete                        |
  +-----------------------------------+

  Key:
  (G) 3px primary blue drop indicator line (vertical for beside-block/column, horizontal for insert).
  (H) DragLabel: icon + gadget name, box title, or first 80 chars of text; positioned away from (G)
      and clamped inside viewport bounds.
  (I) Column width badge showing named fractions (1/4, 1/3, 1/2, 2/3, 3/4) or localized percentages.
  (J) 1px vertical snap guide shown while the dragged gap is locked onto a stop.
```

### 9.3 Adjacent headline-number divider and narrow-page stacked columns

```text
  Adjacent headline-number columns (page width >= 600px):

  +--------------------+   :   +--------------------+
  |  42,180            |   :   |  98.4%             |
  |  Total cases       |  (K)  |  Verified          |
  +--------------------+   :   +--------------------+

  Narrow-page stacked columns (page width < 600px):

  +-----------------------------------+  <-- (L) flex-direction: column
  |  Column 1 (full page width)       |          24px vertical gap;
  +-----------------------------------+          column-gap separator
                   24px                          and (K) divider hidden
  +-----------------------------------+
  |  Column 2 (full page width)       |          (stored column widths
  +-----------------------------------+           stay unchanged)

  Key:
  (K) 1px vertical divider (::before pseudo-element in RowBlock.module.css) drawn
      in the gap only when two adjacent columns each hold a sole headline number.
  (L) @container page (width < 600px) stacks columns vertically (flex: none),
      hides column-gap separators (ColumnNodeView.module.css) and the number
      divider, and disables side-by-side drag while keeping "Put beside the block
      above" working in the block menu.
```

## 10. Decisions

In addition to the product choices listed in **Decisions made for you** above, these implementation decisions shape the code:

- **Resizing previews changes through ProseMirror `Decoration.node` styles (`LayoutStyles.preview`) and writes node attributes only on release.** The rejected alternative was mutating attributes via `tr.setNodeAttribute` on each `pointermove` and relying on history grouping, which would trigger `DataPageUpkeep`, DOM serialization churn, and undo pollution on every frame. Revisit only if another plugin needs live attribute reads mid-drag.
- **Boxes use two ProseMirror node types (`container` and `cellContainer`) for one stored `container` block type.** The rejected alternative was a single `container` node with `content: "pageBlock+"`, which would allow ProseMirror commands and pastes to insert rows inside a column's box and produce unstorable documents. Revisit only if `DataPageDocument` allows nested rows inside columns.
- **Attribute writes go through `BlockAttributeStep` (`setBlockAttributes`), which maps positions after preceding inserts (bias `+1`), instead of plain `tr.setNodeAttribute`.** The rejected alternative was standard `AttrStep`, whose default bias `-1` mis-maps attribute undo steps when `AddLine` inserts or removes a temporary paragraph right before a resized block. Revisit only if ProseMirror changes `AttrStep.map` bias or `AddLine` stops inserting temporary nodes.
- **`BlockMoves.moveBlock` places before cutting and `PageRows` uses `ReplaceAroundStep` when wrapping or unwrapping rows.** The rejected alternative was deleting the moved block first or replacing a target block with a newly constructed `row`, which shifts positions and unmounts live widgets<sup>G14</sup> in stationary sibling blocks. Revisit only if gadgets<sup>G5</sup> become stateless.
- **`createWidgetHostRegistry` defers discarding detached gadget<sup>G5</sup> DOM hosts until the `_queueEmit` microtask and skips notifying React when an unchanged gadget reattaches before its old view detaches.** The rejected alternative was synchronous eviction inside `_detach`, which evicted live widget<sup>G14</sup> DOM hosts mid-transaction whenever a moved row held more than `maxParkedHosts` (5) gadgets. Revisit only if `maxParkedHosts` is removed or ProseMirror preserves node views across moves.
- **Node views replace ProseMirror's default selection handling with `createSelectionMark`.** The rejected alternative was ProseMirror's default `NodeSelection` styling, which sets `draggable="true"` on the selected node view and lets native HTML5 drag intercept pointer drags on maps, column gaps<sup> G3</sup>, and handles. Revisit only if ProseMirror stops setting `draggable` on selected node views.
- **`PageHeader` mounts a temporary React `OpeningLineInput` instead of keeping an empty paragraph above a leading row or box.** The rejected alternative was inserting a real paragraph on click, which leaves an unwanted empty block in the saved page and undo stack if the author blurs without typing. Revisit if empty leading paragraphs become acceptable in saved pages.
- **Action items in the block menu (other than callout<sup>G2</sup> look choices) derive enabled state by dry-running `action.apply` on an undispatched transaction (`createBlockAction`).** The rejected alternative was writing separate `canRun` predicates for every move and size action, which risks drift from the actual layout constraints. Revisit if speculative transaction execution ever measures as a bottleneck on very large pages.
- **`RowBlockAdapter` sets `traits: { canBeWide: true }` and `BlockMenuItem` renders `Menu.CheckboxItem` for toggle actions, while the `"Wider than the text"` action from PX65 waits for M13.** `RowBlockAdapter`'s `traits: { canBeWide: true }` is already active in M06 so `SharedBlockAttributes` (`createDataPageNodes.ts`) preserves `wide: true` on stored rows when round-tripping through `DataPageEditorAdapter`, while `BlockMenuItem` wires checkbox rendering ahead of M13. The rejected alternative was registering `"Wider than the text"` in M06 before M13 adds narrow-page wide-block styling, which would expose a toggle with no visual effect. Revisit only if wide-block rendering moves ahead of M13.

## 11. Deliberately not handled

- **Future data-page milestones:** Real gadget<sup>G5</sup> kinds such as charts, maps, tables, and headline numbers<sup> G6</sup> with `keepsHeight: true` (M07), extended width stops and open-column affordances in `BlockSizes` and `PageRows` (M09), picture sizing (M11), extended width actions including **Wider than the text** from PX65 (M13), and the published-page reader reusing `RowBlock.module.css` and `ContainerBlock.module.css` (M14).
- **Deferred follow-ups:** AVA-1014 (even column bottoms when stacked columns differ in height) and AVA-1015 (reordering whole columns by keyboard without dragging).
- **Verification limits:** Native VoiceOver speech output, operating-system shortcut interception, and physical touch / multi-touch hardware were not tested. The latest follow-up repairs were browser-tested in Chromium only, and because the shared local Supabase stack's functions answered HTTP 503, browser specs ran through a local seed-only harness rather than the full Supabase function stack.

## 12. Open questions

These choices are not settled. Where an option is marked "No action required", merging this change as it is chooses that option; otherwise, merging as it is leaves the current code in place until the follow-up work is tracked.

1. **Should the add menu offer both Callout<sup>G2</sup> and Warning entries (superseding PX14), or keep only one Callout entry as PX14 specifies?**
   - **Recommendation:** Keep both **Callout<sup>G2</sup>** (`info`) and **Warning** (`warning`) in the add menu, superseding PX14 in **Decisions made for you** above. Authors typing `/warning` or browsing the add menu can insert a warning callout in one step instead of inserting an info callout and opening the block menu to change **Look**, and `getBlockLabel` reuses `LayoutInsertItems` to give dragged warning callouts their own alert icon and fallback name without a separate surface table. Saved pages are unaffected because both entries create standard `container` blocks.
     - **No action required.** The branch already registers both items in `src/views/DataPageView/editor/InsertItems/LayoutInsertItems.ts`, translates their labels and search keywords across all eight locale catalogs, and covers them in `InsertItems.test.ts` and `getBlockLabel.test.ts`.
   - **Alternative:** Follow PX14 and offer only one **Callout<sup>G2</sup>** entry in the add menu starting with the `info` look. This keeps the add menu shorter and avoids promoting `info` and `warning` into the add menu while **Card** and **Plain** remain block-menu-only.
     - **Required before merging:** The author removes the `warning` item from `src/views/DataPageView/editor/InsertItems/LayoutInsertItems.ts`, restores `warning` to the `callout` item's search keywords, updates `src/views/DataPageView/editor/getBlockLabel/getBlockLabel.ts` if empty warning boxes should keep `IconAlertTriangle` and **Warning** during drags (otherwise they fall back to `IconInfoCircle` and **Callout<sup>G2</sup>**), updates `src/views/DataPageView/editor/InsertItems/InsertItems.test.ts` and `src/views/DataPageView/editor/getBlockLabel/getBlockLabel.test.ts`, and re-extracts the locale catalogs.

2. **Should imported boxes with `subtle` ("Light background") or `neutral` ("Gray background") surfaces receive visual CSS styles before merging, or defer those styles to the reader and dashboard-conversion milestones?**
   - **Recommendation:** Merge this change without adding CSS rules for `subtle` and `neutral`, and track adding them before the reader (M14) and legacy dashboard editing (M19) milestones rely on `ContainerBlock.module.css`. Authors cannot create `subtle` or `neutral` boxes in M06, and converted dashboards do not open in the new editor until M19, while `ContainerBlockAdapter`, `BoxNodeView`, and `BoxActions` already preserve both stored `surface` values and label them **Light background** and **Gray background** in the block menu.
     - **Required after merging:** The reviewer files a follow-up ticket (or adds an acceptance item to M14/M19) to add `[data-surface="subtle"]` and `[data-surface="neutral"]` background and padding rules to `src/views/DataPageView/blocks/ContainerBlock.module.css` and include both selectors in the `< 96px` narrow-column rule in `src/views/DataPageView/page/PageBody/PageBody.module.css`.
   - **Alternative:** Add CSS rules for `subtle` and `neutral` before merging. This makes the shared `ContainerBlock.module.css` contract cover all six stored surfaces in `DataPageDocument` now (matching the legacy `data-max-width` rules and `BoxNodeView` legacy box title<sup> G7</sup> input already in M06) and ensures a box whose menu displays **Light background** or **Gray background** (including the `subtle` box in `shared/models/DataPage/DataPageDocument/fixtures/makeFullDataPage.ts`) does not render identically to **Plain** (`none`).
     - **Required before merging:** The author adds `[data-surface="subtle"]` and `[data-surface="neutral"]` visual rules to `src/views/DataPageView/blocks/ContainerBlock.module.css` and includes both selectors in the `< 96px` column rule in `src/views/DataPageView/page/PageBody/PageBody.module.css`.

## 13. Sources

[1] M. L. Balinski and H. P. Young, *Fair Representation: Meeting the Ideal of One Man, One Vote*, 2nd ed., Brookings Institution Press, 2001 (Hamilton / largest-remainder apportionment method).
[2] W3C WAI-ARIA Authoring Practices Guide (APG), "Window Splitter Pattern". https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Confirm your local Supabase stack is healthy (on a branch other than `develop`, check `ava supabase status` before running any database command and do not reset or switch a shared stack other worktrees rely on). Start the development server, open the printed URL, and sign in with the seeded user in `seed/SeedData.ts`.

   ```sh
   pnpm dev
   ```

2. Open `/<workspace-slug>/page-editor-dev` using `TEST_WORKSPACE_SLUG` from `seed/SeedData.ts` (for example `/avandar-labs/page-editor-dev`).
3. Type two paragraphs separated by Enter:

   > First paragraph

   > Second paragraph

4. Hover **Second paragraph**, grab its grip<sup>G1</sup> handle in the left margin, drag to the right side of **First paragraph** until the vertical blue drop line appears, and release.
   - **Expected:** The two paragraphs sit side by side in a 50% / 50% row, and pressing Undo (`Cmd+Z` / `Ctrl+Z`) once restores the two stacked paragraphs. Press Redo (`Cmd+Shift+Z` / `Ctrl+Shift+Z`) to bring the row back.
5. Drag the vertical gap between the two columns.
   - **Expected:** A width badge (`1/3 and 2/3`, `1/2 and 1/2`, etc.) and a 1 px snap guide<sup> G11</sup> appear at quarters and thirds; holding `Alt` moves smoothly without snapping; pressing `Escape` mid-drag cancels without changing widths.
6. Tab to the column gap<sup> G3</sup> separator, press `ArrowLeft` and `ArrowRight` to jump between stops, and press `Shift+ArrowLeft` or `Shift+ArrowRight` to move by 1%.
7. On a blank line, type `/callout` and choose **Callout<sup>G2</sup>**, then click its grip<sup>G1</sup> handle to open the block menu and switch **Look** between **Info**, **Warning**, **Card**, and **Plain** (confirming the menu stays open and shows the active check mark). Repeat `/warning` to confirm **Warning** inserts a warning callout directly.
8. Put the caret inside text in a column of a row, press `Escape` once to select that block, and press `Cmd+/` (`Ctrl+/`) or `Shift+F10` to open the block menu. Exercise **Move up**, **Move down**, **Move left**, **Move right**, **Wider**, **Narrower**, **Make columns equal**, **More space above<sup> G13</sup>**, and **Less space above**. Then close the menu and press `Escape` a second time to select the enclosing row (or callout<sup>G2</sup>) and confirm `Cmd+/` (`Ctrl+/`) or `Shift+F10` opens its container-level menu (**Move up**, **Move down**, **Make columns equal** or **Look**, **More/Less space above**).
   - **Expected:** Repeatable items keep the menu open, hitting a boundary disables the item without dropping focus, and Undo reverses each step cleanly.
9. Narrow the browser viewport until the page container is under 600 px wide.
   - **Expected:** Columns stack vertically, column gap<sup> G3</sup> separators hide, and **Put beside the block above** in the block menu still creates a row.
10. With a row or callout<sup>G2</sup> as the first block on the page, click the **Write above the first block** strip below the page title, type a line or paste rich text, and confirm it inserts above the first block in one undo step. (With a leading non-text atom such as a gadget<sup>G5</sup>, pressing `Enter` or `ArrowDown` at the end of **Page title** opens the same input.)
11. Run the DataPageView unit and integration test suite (exercises layout math, height matching, upkeep repairs, paste guards, widget<sup>G14</sup> host preservation, and read-only enforcement without requiring Supabase):

   ```sh
   pnpm test:frontend src/views/DataPageView
   ```

12. When a healthy local Supabase stack is available, run each layout E2E spec one at a time:

   ```sh
   pnpm test:e2e data-page-layout.spec.ts
   ```

   ```sh
   pnpm test:e2e data-page-layout-controls.spec.ts
   ```

   ```sh
   pnpm test:e2e data-page-layout-dense.spec.ts
   ```

   ```sh
   pnpm test:e2e data-page-layout-imported.spec.ts
   ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Block grip (grip) | The drag handle beside a top-level block or in the top corner of a block inside a column or callout<sup>G2</sup>. Dragging it moves the block and clicking it opens the block menu. |
| **G2** Callout box (callout) | A bordered or tinted box that groups other blocks on a data page. Stored as a single `container` block type, represented in ProseMirror as `container` on the page and `cellContainer` inside a column. |
| **G3** Column gap | The vertical space between two adjacent columns in a row. In the editor it hosts an interactive separator (`role="separator"`) that authors drag or move with arrow keys to resize the two columns. |
| **G4** Drop indicator | The 3 px blue line rendered over the page during a block drag to show where the block will land when released. |
| **G5** Gadget | A data-page block that displays a visual component such as a chart, map, table, or headline number<sup> G6</sup>, as opposed to text or a layout container. |
| **G6** Headline number | A compact KPI number gadget<sup>G5</sup> on a data page that keeps its own natural height instead of stretching to match taller blocks placed beside it. |
| **G7** Legacy box title | A single-line title field preserved on callout boxes<sup> G2</sup> imported from older dashboards. New callouts omit it because authors write a heading inside the box instead. |
| **G8** Locked block | An uneditable placeholder node (`lockedBlock` in code) used when a saved page contains a block type that has no registered editor adapter in this version of the app. |
| **G9** Mapping bias | The direction (`-1` or `+1`) ProseMirror uses when mapping a document position across an insertion at that exact offset: `-1` stays before the inserted content, while `+1` shifts after it. |
| **G10** Parking lot | An off-screen, full-sized `div` managed by `createWidgetHostRegistry` that temporarily holds detached gadget<sup>G5</sup> DOM elements during a synchronous ProseMirror move so live charts and maps do not remount. |
| **G11** Snap guide | The 1 px vertical guide line drawn over a row while a dragged column gap<sup> G3</sup> is locked onto a quarter, third, half, or equal-column stop. |
| **G12** Snap stop | A preset column-width boundary (quarters, thirds, half, or the midpoint between two adjacent columns) that dragging a column gap<sup> G3</sup> or pressing an arrow key jumps to. |
| **G13** Space above | Extra vertical margin (`spaceAbove` in code, 0 to 400 px) stored on a block or row. Adjusted by dragging the bar above top-level blocks or from the block menu (where setting it on the first block of a column updates the enclosing row). |
| **G14** Widget | The live mounted chart, map, or table component rendered inside a gadget<sup>G5</sup> block's off-editor DOM host element. |

</small>
