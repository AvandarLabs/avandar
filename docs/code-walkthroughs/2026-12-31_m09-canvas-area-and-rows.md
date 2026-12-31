# How canvas areas and ready-made rows work

<small>Prepared December 31, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>132</td><td>Insertions (+)</td><td>9,610</td></tr>
> <tr><td>Added</td><td>49</td><td>Deletions (-)</td><td>347</td></tr>
> <tr><td>Deleted</td><td>1</td><td>Net change</td><td>+9,263</td></tr>
> </table>

</small>

## Decisions made for you

Made during planning and building so that work could continue. The owner has not
confirmed them.

### PX22. Resizing something in a canvas area without a mouse (2026-12-26)

**Question.** In a canvas area the arrow keys move the selected item, and Shift
with an arrow moves it further. How is it resized with the keyboard?

**Chosen.** "Wider", "Narrower", "Taller" and "Shorter" in the block menu. The
menu stays open, so a step can be repeated, and repeated steps are one undo.

**Why.** The design already gives the arrow keys to moving, and names the block
menu as the way to do everything without dragging.

| Also considered | Why not |
| --- | --- |
| A resize mode, started and ended with a key | A hidden mode is easy to get stuck in and hard to discover |

**Recommendation followed:** yes.

**Affects.** The prototype used Shift with an arrow for this. The design has
since given that to larger steps.

**To change it.** Entries in one list.

### PX23. How far one key press moves something in a canvas area (2026-12-26)

**Question.** How far does an arrow key move the selected item?

**Chosen.** 8 pixels, and 40 with Shift.

**Why.** 8 pixels is the step in the prototype and the everyday spacing of the
design system. Items placed this way line up with each other.

| Also considered | Why not |
| --- | --- |
| 1 pixel, and 8 with Shift | Crossing an area takes hundreds of key presses, and one pixel is not visible to most people |

**Recommendation followed:** yes.

**Affects.** Placing to the exact pixel is only possible with the mouse.

**To change it.** Two numbers.

### PX24. Dragging past the bottom of a canvas area (2026-12-26)

**Question.** Does a canvas area grow when an item is dragged past its bottom
edge?

**Chosen.** No. The item stops at the edge. The author makes the area taller by
its bottom edge or in the block menu.

**Why.** Everything below would jump while someone is still dragging. The height
stays something the author chose.

| Also considered | Why not |
| --- | --- |
| The area grows by itself | The page moves under the pointer, and one slip leaves a very tall area |

**Recommendation followed:** yes.

**Affects.** Same behavior as in the prototype.

**To change it.** One rule. Pages are not affected.

### PX25. Which rows a gap lines up with (2026-12-26)

**Question.** Gaps between columns stop at the edges of "nearby rows". Which
rows count?

**Chosen.** The nearest row above and the nearest row below. Text and single
blocks between them are skipped. A row more than about 560 pixels away does not
count.

**Why.** A heading between two rows of charts is normal, and the rows should
still line up. The distance comes from the prototype.

| Also considered | Why not |
| --- | --- |
| Only rows that touch it | One line of text between two rows would turn lining up off |

**Recommendation followed:** yes.

**Affects.** The prototype looked at every row within that distance. Two rows
mean fewer stops in the way.

**To change it.** One number and one filter.

### PX74. Cutting a chart or a map (2026-12-26)

**Question.** Someone selects a chart, a map or another block with data, and
presses Ctrl or Cmd with X. Does it go away?

**Chosen.** No, it is copied and stays where it is, and a short message says so:
"Copied. It stays here until you delete it." Text is cut as usual. So is a whole
row or callout, and undo brings it back.

**Why.** The spec says that cutting never removes a selected chart or map. But
people expect what they cut to disappear. Without a word, nothing seems to
happen, and after pasting there are two.

| Also considered | Why not |
| --- | --- |
| The same without a message (planned at first) | Looks as if the keys did not work, and leaves a second copy nobody expected |
| Cut it like text | The spec rules it out |

**Recommendation followed:** yes, and added the message.

**Affects.** To move a chart, people drag it or use the block menu.

**To change it.** Leave out one message, or cut as usual, which changes the
spec.

### PX77. Selecting a row, a callout or a canvas area with the keyboard (2026-12-26)

**Question.** Escape selects the block around the cursor (PX20). How does
someone select the row, callout or canvas area around that block without a
mouse?

**Chosen.** With Escape again. Each press goes one step out: from the text to
its block, and then to the row, callout or canvas area around it. In a canvas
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

### PX81. Moving a block from the page onto a canvas area (2026-12-26)

**Question.** A canvas area has buttons that add new things to it. Can a block
that is already on the page be put there too, and taken off again?

**Chosen.** Yes. A block can be dragged onto a canvas area and lies where it is
dropped. Without a mouse, "Put on the canvas area" is in the menu of a block
right above or below an area, and puts it where it covers nothing. "Take off the
canvas area" puts it below the area. Each is one undo.

**Why.** The approved prototype has both the dragging and the way out. Without
them a finished chart would have to be made again to lie on a map.

| Also considered | Why not |
| --- | --- |
| Only new things, with the buttons on the area | A finished chart has to be made again |
| Offer the entry for every block on the page | With two areas on a page it would have to ask which one. "Move up" and "Move down" bring a block next to the right one |

**Recommendation followed:** yes.

**Affects.** Two more entries in the block menu, shown only where they apply.

**To change it.** Take out two entries and one drop target. Pages are not
affected.

### PX82. "Bring forward" and "Send back" (2026-12-26)

**Question.** Several things lie on top of each other on a canvas area. How far
does "Bring forward" move one of them?

**Chosen.** Past the next thing that overlaps it, and "Send back" the same way
down. If nothing on that side overlaps it, the entry is greyed out. The menu
stays open, so it can be pressed again.

**Why.** One step in a list often changes nothing, because the next thing in the
list lies somewhere else on the area. Then the button seems broken.

| Also considered | Why not |
| --- | --- |
| One step in the full list | Often changes nothing that can be seen |
| All the way to the front or the back, as in the prototype | The approved design uses the words for one step |

**Recommendation followed:** yes.

**Affects.** Getting from the back to the front of a pile of five takes up to
four presses.

**To change it.** One rule in one place. Pages are not affected.

**Added.** Something on an area can end up completely covered. It is still on
the page, and a phone shows it. When the page is published, the publish screen
names it and leads to it (M16, PX133).

### PX83. Pasting something that was copied from a canvas area (2026-12-26)

**Question.** Someone copies a text or a chart that lies on a canvas area. What
happens when they paste it?

**Chosen.** On a canvas area it is added there, a little to the side of the one
it was copied from. Anywhere else on a page the text or chart itself arrives as
an ordinary block, and a chart keeps its height.

**Why.** A place on a canvas area means nothing outside of one. It is what
people expect when they copy a chart, not its position.

| Also considered | Why not |
| --- | --- |
| Make a new canvas area around it | Nobody asked for one, and the page fills with areas that hold one thing |

**Recommendation followed:** yes.

**Affects.** Several things copied together arrive one below the other when
pasted on the page.

**To change it.** One rule for pasting. Pages are not affected.

### PX84. Lining up a normal row with a wider one (2026-12-26)

**Question.** On a narrow page a row can be wider than the text (PX65). Does the
gap in a normal row stop at the gaps of a wider row above or below it?

**Chosen.** No. A gap lines up with the nearest row above and below only when
that row starts and ends at the same edges. The usual stops at quarters and
thirds work everywhere, and the middle is the same for both.

**Why.** The two rows change their width differently when the window does. A gap
that lines up on the author's screen would be off on a reader's, so the line
would promise something that does not last.

| Also considered | Why not |
| --- | --- |
| Line up by the place on the screen, as in the prototype | True only at one window width |

**Recommendation followed:** yes.

**Affects.** Only narrow pages with a wide row, and rows inside a callout.

**To change it.** One condition. Pages are not affected.

### PX85. What an empty spot in a ready-made row offers (2026-12-26)

**Question.** "Two equal columns" and "Two thirds, one third" arrive with empty
columns. Which buttons does an empty column show?

**Chosen.** "Text", "Chart", "Map" and "Number", and "Picture" once pages can
have pictures. "Text" puts the cursor in the column. Clicking into the column
and typing, or pressing `/`, works as well.

**Why.** A chart with a few sentences beside it is a common reason for two
columns, and the approved prototype offers "Write text" beside a chart and a
map. The line that says "Write, or press / to add something" shows only once the
cursor is in the column. Until then the three buttons look like the only
choices.

| Also considered | Why not |
| --- | --- |
| Without "Text" (planned at first) | Looks as if a column could not hold text |
| A fifth button, "Something else", as in the prototype | `/` opens the same list, and five or six buttons do not fit a narrow column well |

**Recommendation followed:** in part. The same buttons, and "Text" as well.

**Affects.** Also a column whose last block was cleared.

**To change it.** One entry in one list.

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
a height that someone set, and a headline number keeps its own. One undo takes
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

## 1. Purpose

A data page author can put a chart beside text in a row, but needed a way to put a label over a map. Common arrangements, such as four numbers or a map with two charts, also took several separate insertions. Two rows could have nearly matching columns, with no easy way to line up their dividers.

This change:

- Makes canvas areas editable and saves their contents with position and size (§4).
- Lets authors overlap and reorder cards while keeping the selection and text caret visible during editing (§5).
- Adds canvas move and resize controls and stacks the same cards when the editor becomes narrow (§6).
- Adds four ready-made rows and lets compatible rows share column stops<sup> G3</sup> (§7).
- Lets authors transfer content onto and off a canvas while keeping each canvas area whole (§8).

## 2. Background technical context

```text
shared/models/DataPage/
└── DataPageDocument/
src/views/DataPageView/
├── document/
│   ├── DataPageEditorAdapter/
│   └── DataPageBlockAdapters.ts                 (changed)
├── editor/
│   ├── createDataPageExtensions/                (changed)
│   ├── interactions/                            (changed)
│   └── LayoutStyles/                            (changed)
├── layout/
│   ├── CanvasGeometry/                          (new)
│   ├── CanvasItems/                             (new)
│   └── ColumnWidths/                            (changed)
└── page/PageBody/                               (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `DataPageDocument` | The saved page format, including its blocks and their layout attributes. |
| `DataPageEditorAdapter` | Converts a saved page to editor nodes on load and back to blocks on save. It delegates each block to an adapter. |
| `DataPageBlockAdapters` | The registry that selects a block adapter for each saved block or editor node. Unregistered blocks remain locked. |
| `createDataPageExtensions` | Installs the node views<sup> G8</sup> from `createDataPageNodeViews` and the editability observer from `DataPageEditability`. The observer tells the views when their controls should appear. |
| `interactions` | The editor's pointer interaction code. It starts block drags and column gap resizing and shares their feedback with page controls. |
| `LayoutStyles` | Supplies the styles that draw stored layout attributes and temporary drag previews. It commits layout changes to the editor document. |
| `CanvasGeometry` | Converts canvas item<sup> G1</sup> boxes between stored coordinates and screen coordinates for movement and resizing. |
| `CanvasItems` | Calculates changes to items within a canvas area, including placement and layer order<sup> G7</sup>. |
| `ColumnWidths` | Calculates column widths and the stops available when an author moves a divider. |
| `PageBody` | Renders the editable page, its handles, menus and overlays. Its styles determine how rows and canvas items<sup> G1</sup> appear. |

</small>

## 3. Shape of the solution

Canvas areas and rows use the page editor's existing document, history and save path. An editable canvas area<sup> G4</sup> lets authors place and overlap cards within its bounds. A row controls the relative widths of its columns. The two layout mechanisms meet at the editor's interaction layer, where both pointer previews and committed changes use the same layout attributes.

```mermaid
flowchart TD
  A["Saved page document"]
  B["Block adapters load the editable document"]
  C["Canvas move and resize controls"]
  D["Row divider controls"]
  E["Preview draws temporary styles"]
  F["Commit updates the document and records undo"]
  G["Block adapters serialize the document for save"]
  A --> B
  B --> C & D
  C & D --> E
  E -->|"Release with a change"| F
  F --> G
```
> *The canvas and row controls both produce document changes. Drag previews draw the proposed values while the editor still holds the original document.*

## 4. A canvas item stores a box around ordinary page blocks

The existing document format already supplies `canvas` blocks, so the editor can open an existing area as soon as it recognizes the block's nodes. `CanvasBlockAdapter` is registered in `DataPageBlockAdapters` to replace the locked placeholder. It converts a saved canvas to a `canvasArea` node containing zero or more `canvasItem` nodes. Each item is the positioned container behind one visible card and contains one or more cell blocks<sup> G2</sup>, such as a paragraph, a gadget<sup>G5</sup> or a cell callout. The same block adapters translate those children as the ones in ordinary columns. A row or another area cannot be a child of an item, and a canvas cannot go inside a column.

The area stores its height, and each item stores its ID and rectangle. Text and gadgets<sup>G5</sup> keep their own IDs and content. Later items in the area draw over earlier ones. When the saved representation is needed, the adapter reads the current node attributes and serializes its children. It supplies missing item IDs and trims a width that extends beyond the inline end of the area. Existing valid boxes and their block order round-trip without a format migration. On the development route, `DevDataPageView` supplies the page session with a browser store, so edits load and save in local storage for the current workspace.

```mermaid
erDiagram
    DATA_PAGE_DOCUMENT ||--o{ CANVAS_AREA : contains
    CANVAS_AREA ||--o{ CANVAS_ITEM : "contains in layer order"
    CANVAS_ITEM ||--|{ CELL_BLOCK : contains
```
> *The item supplies the placement. Its children carry the editable text and gadget<sup>G5</sup> settings.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Data Page document** | The same saved page shape holds text, gadgets<sup>G5</sup>, row blocks and canvas areas. |
> | **Canvas area** | A bounded part of the page in which cards can overlap. |
> | **Canvas item<sup> G1</sup>** | A rectangle with an ID, position and size. |
> | **Cell block<sup> G2</sup>** | Content permitted inside a column or an item, for example a paragraph or a gadget<sup>G5</sup>. |

## 5. Canvas contents follow the saved layer order while selection stays visible

Overlapping items make stored order, selection and typing three distinct concerns. The canvas node views<sup> G8</sup> draw the area and the cards in document order. An item's outer element normally creates its own stacking layer, so a gadget's<sup>G5</sup> legend and buttons stay under cards drawn in front of it. Selection removes that outer isolation while the inner content keeps its own layer. The outline and resize corner can then draw above overlapping cards while the contents stay in their original order. The resize corner can still receive a press when it overlaps the area height handle.

```text
+--------------------------------------------------+
| +-------------------------+                      |
| | Survey notes (selected) |                      |
| |              +----------|----------+           |
| +--------------|----------o Follow-up|           |
|                +---------------------+           |
| [Text] [Chart] [Number] [Map]                     |
+------------------------====----------------------+
                         ==== Area height handle
o Resize corner of Survey notes
```

### 5.1 The caret can temporarily lift an item into view

`createCanvasKeys` installs `createCaretFrontPlugin`, which uses the screen coordinates of a collapsed text caret to see whether a different item's DOM covers it. When covered, the editor marks the caret's item with `data-caret-front`. The marker stays while the text selection's head remains inside that item. It raises the item when the editable editor has focus or when focus is inside the text toolbar, for example while editing a link. A nonempty text selection can retain an existing marker but does not trigger a new lift.

A caret outside the viewport cannot be found by hit testing until a later update reports it on screen. The effect uses a DOM attribute and styles, so it adds no history item and saves no new layer order<sup> G7</sup>.

```mermaid
stateDiagram-v2
  direction LR
  state "Item follows stored layer order" as StoredOrder
  state "Item is marked for temporary lift" as Marked
  [*] --> StoredOrder
  StoredOrder --> Marked: Covered caret
  Marked --> StoredOrder: Text selection leaves
```
> *A marked item rises while editor or text toolbar focus activates the CSS rule. Focus leaving both restores the visible order even if the marker is retained.*

| Transition | Condition |
| --- | --- |
| Mark an item | An editor update finds a collapsed text caret within the item. Hit testing its midpoint finds a different item's element on top. |
| Keep the marker | The text selection head stays in the same item. A text range within that item may retain the marker. |
| Remove the marker | The text selection head enters another item or leaves canvas items<sup> G1</sup>, or the editor switches away from a text selection. |

```text
+----------------------+
| Background item      |
|  +--------------+   |
|  | Survey notes  |   |
|  | Active caret  |   |
|  +--------------+   |
+----------------------+
The item with the caret is temporarily drawn over the other item.
```

### 5.2 The block menu moves an item past one overlapping neighbour

The caret lift changes what the author sees while typing. The layer actions in **Block options** change the saved order by moving a card past one overlapping neighbour.

**File: `src/views/DataPageView/layout/CanvasItems/CanvasItems.ts`**

```typescript {6-9}
function _findRestackIndex(
  options: CanvasPlace & { side: "front" | "back" },
): number {
  ...
  const isTouching = (other: ProseMirrorNode, otherIndex: number) => {
    const isOnSide = side === "front" ? otherIndex > index : otherIndex < index;
    return isOnSide && _doOverlap([_getBox(item), _getBox(other)]);
  };
  return side === "front"
    ? area.children.findIndex(isTouching)
    : area.children.findLastIndex(isTouching);
}
```

The search treats boxes as overlapping when their interiors intersect on both axes. Cards that only share an edge cannot produce a visible layer step. With stored order A, B, C and only A and C overlapping, **Bring forward** on A produces B, C, A. Any intervening non-overlapping card is skipped. Relative order among the other cards stays fixed.

**File: `src/views/DataPageView/layout/CanvasItems/CanvasItems.ts`**

```typescript {5-12}
export const CanvasItems = {
  ...
  restack: ({ ... }: Readonly<{ ... }>): boolean => {
    const place = _getPlace({ doc: tr.doc, position });
    const index = place ? _findRestackIndex({ ...place, side }) : -1;
    if (!place || index === -1) {
      return false;
    }
    const { item, areaPosition } = place;
    tr.delete(position, position + item.nodeSize);
    const target = _getItemPosition({ tr, areaPosition, index });
    tr.insert(target, item);
    tr.setSelection(NodeSelection.create(tr.doc, target));
    ...
  },
  ...
};
```

The destination index comes from the original list. Resolving it after deletion inserts after the original target when moving forward and before it when moving back. Reinserting the same node preserves its box and contents, and the transaction selects it at its new position. A missing item or overlap returns before any edit. On the wide canvas, **Block options** disables an action with no destination, and an enabled action keeps the menu open after committing. The narrow stack hides both layer actions.

The block menu restores editor focus when it closes. Placement and layering feedback are separate Lingui messages from `blockPlacementAnnouncement` and `canvasLayerAnnouncement`. The former describes an item's current position and the latter its place in the layer order<sup> G7</sup>.

```text
Block options
  Take off the canvas area
  Wider     Narrower
  Taller    Shorter
  Bring forward   Send back
  Duplicate       Delete
```

## 6. Canvas item positions scale with width and retain fixed vertical measurements

The saved `x` is the distance from the area’s inline start<sup> G6</sup> edge, and `width` is the item’s width. Both are measured in width units<sup> G10</sup>, with 1200 units across the area. `y` and `height` are saved in pixels. The inline start edge is left in English and right in Arabic. `CanvasGeometry` maps the stored coordinates to physical screen pixels for drag and resize, then maps the bounded result back to whole stored units.

**File: `src/views/DataPageView/layout/CanvasGeometry/CanvasGeometry.ts`**

```typescript {10-13}
function _makePhysicalRectFromBox(
  options: Readonly<{
    box: CanvasItemBox;
    surfaceWidth: number;
    direction: PageDirection;
  }>,
): PhysicalRect {
  ...
  return {
    x: direction === "ltr" ? startOffset : surfaceWidth - startOffset - width,
    y: box.y,
    width,
    height: box.height,
  };
}
```

On an 800 px area, an item with `x = 300` and `width = 450` draws 300 px wide. Its left edge is 200 px from the left in English and 300 px from the left in Arabic. A 40 px nudge to the right raises stored `x` to 360 in English and lowers it to 240 in Arabic. A 120 px tall item in a 380 px area stops at `y = 260` if dragged below the area. A resize keeps the item's top and inline start<sup> G6</sup> fixed. An area resize preserves room for the lowest item.

With the entire area selected, **Taller** and **Shorter** in **Block options** change its height.

```text
Block options for the canvas area
  Move up    Move down
  Taller     Shorter
  More space above     Less space above
  Duplicate  Delete
```

### 6.1 A drag previews the box, then saves the release as one change

`createPageInteractions` routes a press on an item’s grip to `startCanvasItemDrag`, which waits for a 4 px movement before treating the press as a drag. A stationary press on the grip can open the block menu.

```text
              +----------------------+
Grip [::::]   | Survey notes         |
              | North station sample |
              +----------------------+
Drag the grip to move the item or click it for options.
```

`startLayoutDrag` captures the document at the start of the gesture. As the pointer moves, `CanvasGeometry` computes a bounded box and `LayoutStyles.preview` supplies temporary styles. Release uses the values from the last pointer move.

```mermaid
stateDiagram-v2
  state "Press on item" as Pressed
  state "Open menu when offered" as Stationary
  state "Draw candidate box" as Preview
  state "Save moved or resized box" as Committed
  state "Discard candidate box" as Discarded
  [*] --> Pressed
  Pressed --> Stationary
  Pressed --> Preview
  Preview --> Committed
  Preview --> Discarded
```
> *One press can become a menu click or a layout preview. Only release with a changed box records an undo entry.*

| Outcome | Condition |
| --- | --- |
| Open menu when offered | Release before crossing the 4 px threshold. A grip press has a menu action. |
| Draw candidate box | Move at least 4 px while the item has a measured freeform surface. |
| Save moved or resized box | Release while the editor remains editable, the document matches the starting document and the proposed attributes differ. |
| Discard candidate box | Escape, pointer cancellation, window blur, a changed document, loss of editability or release at the original box. |

Arrow keys nudge selected items by 8 px or 40 px with Shift. `createCanvasKeys` sends the resulting box directly to `LayoutStyles.commit`. The block menu provides **Wider**, **Narrower**, **Taller** and **Shorter**. The sizing actions pass the current document to `BlockSizes.getStepChanges`, which calls `makeItemStepChangesFromDocument` for an item. Sizing actions keep the menu open. `joinUndoBurst` gives repeated uses of the same action on the same block one undo step when each repetition follows within 800 ms and no intervening document edit occurs.

### 6.2 Adding a canvas item searches for open space in the area

After an author inserts a **Canvas area** from the slash menu, the **Add to this area** controls call `CanvasItems.add` with no prescribed box.

```text
/canvas
  Canvas area
  Put text on top of maps and charts
```

```text
+----------------------------------------------+
|                                              |
| Put text and data anywhere in this area,      |
| even on top of each other.                    |
|                                              |
| [Text] [Chart] [Number] [Map]                  |
+----------------------------------------------+
```

**File: `src/views/DataPageView/layout/CanvasItems/CanvasItems.ts`**

```typescript {6-10}
function _findFreeBox(options: {
  area: ProseMirrorNode;
  size: ItemSize;
}): CanvasItemBox {
  const { area, size } = options;
  const steps = _getSearchSteps({ area, size });
  const freeBox = _findClearBox({ area, size, ...steps });
  if (freeBox) {
    return freeBox;
  }
  ...
  return edgeBox ?? _fitInArea({ area, box });
}
```

The grid tries the requested size from the start edge across each row, starting 24 units from the inline edge and 24 px from the top. The horizontal step is 72 units and the vertical step is 40 px. `_findClearBox` accepts a candidate only if its far edges fit inside the area and its interior clears every existing item. In an empty 380 px tall area, that puts a 480-unit-wide, 120 px tall text item at `(24, 24)`. For a second item, the candidate at `(456, 24)` still overlaps the first. The first clear grid position is `(528, 24)`.

If the original grid misses, `_findFreeBox` fits the size to the area, then tests the fitted grid plus origins along the top and inline start<sup> G6</sup> edges and at the far edges of existing items. Using these additional origins can find room between grid points. If both passes miss, the bounded offset advances by 48 width units<sup> G10</sup> and 28 px per existing item and cycles every six items. This guarantees a box inside the area and permits overlap when the search finds no clear candidate. A duplicate instead tries diagonal offsets for an unused origin and falls back to the first offset when every candidate origin is taken. Its box may overlap existing items.

### 6.3 Narrow editing uses a stack of the same items

When the page container is narrower than 600 px, the CSS displays items vertically. `CanvasGeometry.getStackOrder` groups items whose top is within 32 px of the first top in a band, then orders each band from the inline start<sup> G6</sup> edge. `LayoutStyles` writes that order to CSS. The stored item positions and layer order<sup> G7</sup> are still available when the page widens again.

```mermaid
stateDiagram-v2
  direction LR
  state "Draw stored boxes freeform" as Freeform
  state "Stack cards in reading order" as Stacked
  Freeform --> Stacked: Below 600 px
  Stacked --> Freeform: At least 600 px
```
> *CSS switches at the page container’s width. The document keeps the same box attributes and item order across both transitions.*

`startCanvasItemDrag` and `createCanvasKeys` both call `measureCanvasSurface` before applying geometry changes. It returns dimensions only for an absolutely positioned item. This prevents a drag or nudge from moving a stacked card. The stack hides the resize handles and size actions. A text card fits its contents, while a card that holds a lone gadget<sup>G5</sup> drawing keeps its saved height.

```text
Narrow canvas
+---------------------+
| Survey notes        | First item
+---------------------+
| Follow-up           | Second item
+---------------------+
```

## 7. Ready-made rows and nearby gap stops share ordinary column widths

Rows are the alternative when authoring side-by-side content. Each template<sup>G9</sup> builds a regular row whose column widths add to 1200. A gap resize updates those same widths.

### 7.1 Templates create empty spots or gadgets ready to set up

When an author types `/`, `InsertItems` offers the four row templates<sup> G9</sup> defined in `RowTemplates`.

```text
Insert a row
  Two equal columns
  Two thirds, one third
  Four numbers
  Map and two charts
```

| Template | Initial row |
| --- | --- |
| **Two equal columns** | Two empty paragraphs, with widths of 600 and 600. |
| **Two thirds, one third** | Two empty paragraphs, with widths of 800 and 400. |
| **Four numbers** | Four number gadgets<sup>G5</sup> with widths of 300 and heights of 200 px. |
| **Map and two charts** | Two equal columns. The 504 px map matches two 240 px charts and their 24 px gap. |

The first two templates<sup>G9</sup> use the ordinary blank-paragraph representation. An empty column shows **Text**, **Chart**, **Map** and **Number** in a toolbar named **Fill this spot** for assistive technology. Both `OpenSpotButtons` and insertion through `/` call `insertDataPageBlock`. **Text** places the caret in the paragraph. With the caret in an empty spot, its hint stays on one line and ends in an ellipsis when the column is too narrow, so it never covers the buttons. If a chart fills a spot beside a taller map, the `RowHeights` rule shared with ordinary row moves can grow the chart to match. The added chart checks the columns immediately beside it for a lone taller block. A taller map added to the row can grow a lone default-height chart in any column. Existing explicit heights and headline numbers stay at their current height, and the insertion plus adjustment is a single undo step.

```text
Two equal columns
+-------------------+  +-------------------+
| Fill this spot    |  | Fill this spot    |
| Text Chart No. Map|  | Text Chart No. Map|
+-------------------+  +-------------------+
No. = Number
```

```text
Two thirds, one third
+----------------------------+  +-------------+
| Empty spot                 |  | Empty spot  |
+----------------------------+  +-------------+
```

```text
Four numbers
+--------+  +--------+  +--------+  +--------+
| Number |  | Number |  | Number |  | Number |
+--------+  +--------+  +--------+  +--------+
```

```text
Map and two charts
+------------------+  +------------------+
|                  |  | Chart            |
| Map              |  +------------------+
|                  |  | Chart            |
+------------------+  +------------------+
```

### 7.2 A gap can line up with the nearest row above or below

The stops use shares of a row so that compatible gaps stay in line as the page changes width. `ColumnNodeView` gives each divider to `ColumnGap`, which asks `BlockSizes` for the stops and sends drag feedback to `PageOverlays`. The interaction design describes nearby rows. The rows’ left edges and widths must each differ by less than one pixel. The search checks the nearest row in each direction within the current parent, skipping intervening text and other blocks. A row whose outer edges respond differently to viewport changes could line up briefly and drift as the viewport widens.

```mermaid
flowchart TD
  A["Find the nearest sibling row above and below"]
  B{"Same content container, matching edges,<br/>within 560 pixels and at most six columns?"}
  C["Collect reachable row boundaries"]
  D["Use reachable fractions<br/>and equal adjacent widths"]
  E["Choose a position for the drag or arrow key"]
  A --> B
  B -->|"Eligible row"| C
  B -->|"No eligible row"| D
  C -->|"Keep row stops at shared fractions"| D
  D --> E
```
> *Text between the rows does not interrupt matching. An ineligible nearest row does not cause a search farther in that direction.*

#### Step 1. `getNearbyRowStopsFromDocument`

`ColumnGap` passes a screen measurement predicate through `BlockSizes` to the document helper. The helper takes the closest row sibling in each direction within the current parent, so rows inside a callout and page-level rows cannot contribute to each other. It skips an absent candidate, a row with more than six columns, or a candidate that fails the screen predicate. The predicate rejects missing row measurements, mismatched left edges or widths, and a vertical gap greater than 560 px. Testing the nearest row after finding it means that a failing candidate ends the search in that direction.

The helper sums column widths in each qualifying row and passes distinct divider boundaries to `BlockSizes` with the contributing row positions. The final column ends at the edge of the row, so it cannot contribute a divider. Imported rows with more than six columns neither give nor receive row stops<sup> G3</sup> because their dividers follow a different rendering formula.

#### Step 2. `ColumnWidths.withRowStops`

`BlockSizes` passes the qualified boundaries and current widths to `withRowStops`. Its reachable range is bounded by the minimum widths of the columns immediately beside the divider. A column already below the normal minimum may stay at its current width or grow. Within that range, the function merges row boundaries with quarters, thirds and the point where the two adjacent columns are equal. It sorts by boundary for distance and arrow-key selection. At a shared boundary it keeps the row positions so the drag guide can connect both rows. If no nearby rows qualify, the fraction and equal-width stops still apply.

#### Step 3. `ColumnWidths.getSnappedBoundary`

`ColumnGap` converts pointer displacement to width units<sup> G10</sup>. It measures the pointer displacement from the starting boundary and compares that proposal with the merged stops. A stop must fall strictly inside a tolerance of 10 px or one eighth of the reachable range, whichever is smaller after conversion to the same units. Alt sets the tolerance to zero. When no stop is within tolerance, the proposal is rounded to a whole width unit and `withMovedBoundary` clamps it to the reachable range. Left and Right Arrow use the same set to step to the next stop in the requested direction, with no width change when no stop follows. With Shift, either arrow moves by 1% of the row instead.

For two rows 800 px wide with a 56 px gutter, take widths of [505, 695] above and [700, 500] below. The upper row contributes a candidate stop at 505 units. Dragging the lower divider 4 px past it proposes about 511 units because 4 × 1200 / (800 + 56) is about 6 units. The normal drag snaps to 505 and commits [505, 695], connecting both rows with the guide. With Alt held, it commits about [511, 689]. `ColumnGap` passes the chosen boundary to `BlockSizes.getGapChanges` for the width preview and commit. The preview also uses the selected stop's row positions, when available, to draw the guide through those rows.

```text
Upper row     |  Upper row
              |  Snap guide
Lower row     |  Lower row
              ^  Active divider
Drag label: 42% and 58%
```

#### A moved divider preserves the row’s total width

`ColumnWidths.withMovedBoundary` keeps the outer edges of the adjacent pair fixed. It measures one new width from the pair's start to the chosen boundary and the other from the boundary to the pair's end. Their sum stays fixed, the other columns keep their widths and the row still totals 1200 units. `BlockSizes` emits changes for the widths that differ.

#### Matching shares keep gap centers aligned across different column counts

**File: `src/views/DataPageView/page/PageBody/PageBody.module.css`**

```css {9-10}
@container page (width >= 600px) {
  ...
  .pageBodyEditor
    [aria-readonly="false"]
    [data-page-row]:not(:has(> :nth-child(7)))
    > [data-page-column] {
    flex: 0 1
      calc(
        (100% + var(--column-gutter)) * var(--column-width) / 1200 -
          var(--column-gutter)
      );
    ...
  }
  ...
}
```

For up to six columns in an editable page container at least 600 px wide, each column's width is its share of the combined row width and one gutter, with one gutter subtracted. After counting the preceding gaps and half of the current gap, the divider center is `share × (row width + gutter) − gutter / 2`. The count of columns before the divider cancels. The editor uses this formula with its own gutter so that it can line up rows of different column counts at an equal stored share. Minimum-width constraints or gutters that differ on a sufficiently narrow layout can affect exact alignment.

## 8. Copying, pasting and dragging content into and out of canvas areas

The editor handles whole items as containers when copying onto a canvas and ordinary blocks when copying elsewhere. `CanvasPaste` uses a higher priority than `BlockGuards` so it can place a whole item using the area's positioning rules before the general paste handler fits it below the selected block.

| Author action | Result |
| --- | --- |
| Paste whole items into a selected area or item | `CanvasPaste` uses `CanvasItems.makeCopy` to place copies at offset positions and selects the last copy. |
| Paste whole items outside a canvas | The items unwrap into page blocks. A gadget<sup>G5</sup> alone in an item retains its height. |
| Paste a page-only block such as a row while working inside an item | The block goes below the area at page level, or below the outermost callout if the area is inside one. |
| Paste text copied from inside an item | `cleanPastedHtml` strips the enclosing item wrapper for text copied from within it. |
| Cut a whole item holding a single gadget<sup>G5</sup> | The gadget<sup>G5</sup> is copied, stays in place and produces the **Copied. It stays here until you delete it.** message. Ordinary text still cuts. |
| Cut a whole row or callout | A group of supported blocks cuts together and returns on undo. A group containing a locked block stays in place. |

```text
Copied. It stays here until you delete it.
```

Dragging selected text uses the editor's native text drop path. It refuses a selection that crosses an item boundary, a dragged slice holding a whole item, or a drop on a blank part of the area. Inside an item, the plugin rejects disallowed blocks such as rows, areas and page-level callouts in the dragged slice and filters native transactions whose insertion would leave that item. For example, moving the first character of “one” from a column to the start of “other” in an item leaves “ne” in the same column and changes the item’s text to “oother,” as the `CanvasPaste` drag test checks.

Dragging a block by its grip takes the page layout path. In a freeform area, `BlockMoves` can place an ordinary block as a new item through `CanvasItems.add`. The top and bottom edge bands target positions above and below the area. A stacked area only offers the positions above or below it. Rows, areas and boxes that contain rows cannot become items. The menu action **Put on the canvas area** uses the open-space search for a compatible block next to an area. When the search finds no clear position, the menu can place the block over an existing item at a bounded offset. **Take off the canvas area** moves an eligible canvas item's<sup> G1</sup> contents below the area in one undoable transaction.

```text
Block options for the paragraph beside the area
  Move up
  Put on the canvas area
  More space above
  Duplicate
  Delete
```

`createCanvasKeys` runs before `BlockGuards` and handles Enter on a selected item whose first block is a gadget<sup>G5</sup>. It asks the gadget's controls to take focus. On a selected area as a whole, `BlockGuards` handles Enter and starts a line below it. Up and Down can select an adjacent area from outside it. `_selectArea` checks for a neighbouring area directly at a selected block's edge or at a gap between blocks, and finds the containing text block's edge when the caret is in text.

## 9. Editor controls for canvas areas and rows

The canvas controls follow editing focus. An empty editable area has an instructional hint and a toolbar named **Add to this area** for assistive technology. The frame is dashed when the area is unselected and solid when its selection is visible. The bar can appear when the area is selected, its own controls receive focus, the empty-area hint is visible, or the pointer hovers over unused canvas space. While the editor has focus, selecting an item that holds only a drawing, such as a chart, keeps the add buttons reachable even when the item covers the area. A selected text item keeps its resize corner available. When focus leaves the page and the block menu is closed, the page hides the outline and handles shown only for the selection. A read-only editor area has no add bar, hint or edit handles. A press on unused canvas space, which on a narrow page where the items stack includes the gaps between them, leaves the selection as it was and closes an open add menu with its temporary line. When closing that menu would put the selection back inside an item, the whole area is selected instead, so Delete or typing never changes only that item. The editor would otherwise draw a cursor between blocks inside the nearest item, and words typed there would join an item that holds only a chart. A cursor drawn inside an item takes no room, so nothing in the item moves.

## 10. Scope and recorded verification

The M09 changes are the comparison from [46ab38b5c](https://github.com/AvandarLabs/avandar/commit/46ab38b5c) to [b08af0b247](https://github.com/AvandarLabs/avandar/commit/b08af0b247dc88d57082dd0a9d482319c0793f95). The boundary includes M06 side-by-side layout on top of M07 gadgets<sup>G5</sup>. The pull request targets [the M07 branch at 2b53bc7f6](https://github.com/AvandarLabs/avandar/commit/2b53bc7f6ea3312976fed2efb83261758e70b9a7), so it can show upstream M06 files until [PR #404](https://github.com/AvandarLabs/avandar/pull/404) merges.

| Check recorded for [b08af0b247](https://github.com/AvandarLabs/avandar/commit/b08af0b247dc88d57082dd0a9d482319c0793f95) | Result |
| --- | --- |
| Unit tests under `src/views/DataPageView` | 1,026 passed. |
| Data page browser tests | 92 passed. Three tests had one failure each during heavy machine load and passed on every repeat. |
| Static checks on Node 24.15.0 | Passed. |

In the standard-width editor at a 1440 px browser viewport, the **Four numbers** template<sup>G9</sup> displays four setup cards with a clipped **Ask in your own words** label in each one. The browser reports 140 px of text in a 106 px label box.

The recorded checks did not include database tests, the whole end-to-end suite, real gadgets<sup>G5</sup> underneath a selected item, touch or screen-reader use. Reader and published canvas behavior were outside this editor milestone. Picture placement on a canvas is owned by M13. Canvas areas inside columns are also outside M09. Adjacent-column height snapping during manual resize and keyboard/menu column reorder are tracked as AVA-1014 and AVA-1015. M09's automatic height matching when filling an empty spot is part of the editor behavior described above.

## 11. Open questions

There are no open questions for the reviewer.

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. With Node 24 and the standard seed data already available for the branch's local stack, start the Vite app.

   ```sh
   pnpm exec vite --host 127.0.0.1 --port 5175 --strictPort
   ```

2. Open `http://127.0.0.1:5175/avandar-labs/page-editor-dev`. Use the seeded account from `seed/SeedData.ts`. The development editor stores the test page in this browser. Start fresh examples in a new browser profile.
3. In **Page content**, type the following and press Enter.

   > /canvas

   - **Before this change:** An existing canvas area opened as a locked placeholder.
   - **Now:** **Canvas area** is insertable and **Add to this area** offers content controls.

4. Choose **Text** and type the first example. Add another item with **Text** and type the second. Select a card by its border, drag it into overlap and resize it by its bottom corner. Use undo after both changes.

   > Survey notes

   > Follow-up

5. Select a card with Escape from its text. Press Down Arrow and Shift+Down Arrow to check the 8 px and 40 px movements. Open **Block options** with Shift+F10. Choose **Wider** twice in quick succession and check that one undo restores the size after closing the menu. Overlap the cards again. On the rear card, choose **Bring forward** and then **Send back** to verify both changes.
6. Choose **Duplicate** and then open **Block options** for the duplicate and choose **Take off the canvas area**. Check that the content lands below the canvas. Undo the removal and reload to check that position, order and content survive. At a viewport width of 375 px, check that the three cards stack. Widen the viewport to see the freeform arrangement return.
7. Insert **Two equal columns** and check that each empty column shows **Text**, **Chart**, **Map** and **Number**. Add **Map** to one and **Chart** to the other. Repeat in the opposite order in another row and verify the two cards finish at the same height. Undo once to revert the latest insertion and its height changes.
8. On a wide editor in English, add **Two thirds, one third** under **Two equal columns**, leaving a paragraph between them. Focus the upper row's **Column width** divider, then press Shift+Right Arrow five times to set it to 55%. Drag the lower row's divider a few pixels past that position. Confirm it snaps to the upper divider and shows a guide spanning both rows. Undo and repeat with Alt held during the move to verify the divider follows the pointer. Undo again, then focus the lower divider and press Left Arrow to verify that it moves from two thirds to the 55% stop.
9. Add **Four numbers** and **Map and two charts**. Check the four equal number setup cards and the map beside the two stacked chart cards.
10. Run the targeted geometry, row-neighbour and adapter tests to verify stored round trips, snapping limits and right-to-left placement. All selected tests should pass.

    ```sh
    pnpm exec vitest run src/views/DataPageView/document/blockAdapters/CanvasBlockAdapter/CanvasBlockAdapter.test.ts src/views/DataPageView/layout/CanvasGeometry/CanvasGeometry.test.ts src/views/DataPageView/layout/getNearbyRowStopsFromDocument/getNearbyRowStopsFromDocument.test.ts
    ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Canvas item | A positioned container in a canvas area, shown as a card. It holds one or more page blocks and stores its position and size. |
| **G2** Cell block | A kind of page content that can sit inside a column or canvas item<sup> G1</sup>, such as a paragraph, gadget<sup>G5</sup> or callout. |
| **G3** Column stop (row stops) | A position where a row’s divider can snap, such as a matching divider in a nearby compatible row or a common fraction of the row. |
| **G4** Editable canvas area | A bounded part of a data page where an author can position and overlap cards. |
| **G5** Gadget | A page block that displays data, such as a chart, map or headline number. |
| **G6** Inline start | The beginning edge in the page’s reading direction, left in English and right in Arabic. |
| **G7** Layer order | The saved order in which canvas items<sup> G1</sup> are drawn, with later items covering earlier overlapping items. |
| **G8** Node view | The part of the editor that draws a page block and its controls. |
| **G9** Row template (template, templates) | A prearranged row an author inserts with specified columns and, for some choices, gadgets<sup>G5</sup> ready to configure. |
| **G10** Width units | Whole-number shares of a row or canvas area’s width. The full width is 1200 units. |

</small>
