# How canvas areas and ready-made rows work

A canvas area is a block of the page where things sit anywhere and may overlap.
This change also adds four ready-made rows and lets a row's gaps line up with
nearby rows. Paths are under `src/views/DataPageView/`.

## An item is a small stack of blocks

A `canvasArea` node holds `canvasItem` nodes, and later items lie on top of
earlier ones. An item has a place, a size and one or more ordinary blocks
(`document/blockAdapters/CanvasBlockAdapter/`). It cannot hold a row or another
area.

The item only says where its blocks are, so text, gadgets, undo and saving
work in it as they do elsewhere. A block dragged onto an area becomes an item,
and "Take off the canvas area" puts its blocks below the area.

A ready-made row is an ordinary row once added. "Two equal columns" and "Two
thirds, one third" arrive with blank spots. "Four numbers" and "Map and two
charts" arrive with gadgets that say what they still need
(`editor/InsertItems/RowTemplates.ts`).

## What shows on top while you edit

Items lie on each other in their stored order. The editor shows two things
above that order. Neither changes the page, so neither adds an undo step or
marks anything unsaved, and readers see only the stored order.

**The frame of the selected item** is drawn above everything on the area, and
takes no presses. The contents stay where they are in the order, so "Send back"
and "Bring forward" show at once. The corner that changes the size lies above
the frame, so it can be pressed even where another item lies on the selected
one.

**The item with the caret** comes to the front once the caret is at a spot that
another item covers, so that the caret and the words can be seen. It stays in
front while the caret stays in it, also while a link for its words is typed.
Escape, Tab, a click elsewhere, a block action or leaving the page put the order
back. Selected words never bring an item forward, so dragging a selection under
a small item does not hide that item. A click whose caret lands under another
item brings the item forward at once.

An item normally keeps its contents in a layer of its own, so that a map's
legend and buttons stay under whatever lies on the map. A selected item gives
that layer up for its frame, and its contents keep one. The frame is in
`createCanvasItemNodeView.module.css`, and the caret is followed by
`editor/createCaretFrontPlugin/`.

A caret that is off screen at that moment is not seen as covered until the next
change. In WebKit the right arrow at the end of an item's text stays in that
item, while the up and down arrows move to another item's text.

## Places out of 1200, heights in pixels

An item's `x` and `width` are out of 1200, so it keeps its share of the area's
width. Its `y` and `height` are pixels. `x` counts from the edge where reading
begins, so Arabic pages mirror. `layout/CanvasGeometry/` turns these into
screen pixels and back, and keeps every item inside its area. An area cannot
be made shorter than the bottom of its lowest item.

Arrow keys move an item by 8 pixels, or 40 with Shift. On a page under 600
pixels wide, items stack top to bottom, then from the start among items whose
tops are within 32 pixels, and cannot be moved.

## Where a gap stops

Only the gaps between a row's columns have stops; items on an area move
freely. A gap stops at:

- quarters and thirds of the row;
- the place where the two columns beside it are equal;
- the gaps of the nearest row above and the nearest row below, past any text or
  single blocks between them (`layout/getNearbyRowStops/`).

A drag snaps within 10 pixels unless Alt is held, and arrow keys on the gap go
from one stop to the next. Where a row and a quarter or third share a place,
the row wins, and the guide line runs through both rows. Rows of more than six
columns, which only imports make, neither give nor take row stops.

A stop is a share of the row, so the editor sizes up to six columns by the
published formula with its own wider gutter
(`page/PageBody/PageBody.module.css`). Edges then line up in the editor when
they line up for a reader, whatever the number of columns. A column held at its
16 pixel minimum, or in a row so narrow that its gutters shrink, may not line up
exactly.

**This is narrower than the interaction design, which speaks of the rows above
and below.** A gap lines up with the nearest row above and below only when that row
starts and ends at the same edges, because the two change their width
differently when the window does. It must also be in the same page or box and
within 560 pixels. So a row inside a callout and one outside it do not line up,
and when the nearest row does not qualify, none further off is tried.

## Five things that look odd

| What the code does | Why |
| --- | --- |
| `createCanvasKeys` and `CanvasPaste` have priority 1010, just above `BlockGuards` | Otherwise Enter on a chart starts a line below the area, and pasting an item splits the area |
| `measureCanvasSurface` returns nothing while an item is not `position: absolute` | A narrow page stacks the items, so moving one would change a place nobody sees |
| A press on an item's grip, edge or corner becomes a drag only after 4 pixels | Otherwise a click for the menu moves the item |
| Cutting a gadget that is alone in an item copies it, leaves it and says so | A gadget goes away only when someone deletes it, as elsewhere on the page |
| `_selectArea` uses the caret's own position when it is not in a line of text | Between two blocks the caret is directly on the page, and asking for the position after its parent throws there |

## Pasting and dropping never split an area

The editor's own way of fitting content in can cut an area in two or make up an
item. `editor/CanvasPaste/` and `editor/BlockGuards/` prevent that.

**Pasting.**

- Whole items pasted on an area become new items, placed a little off any item
  already there.
- Whole items pasted anywhere else are unwrapped: the page gets their blocks.
- A block that an item cannot hold, such as a row, goes below the area when
  pasted with the caret in an item.
- Text copied from inside an item is stripped of the item around it
  (`editor/cleanPastedHtml/`), so it pastes at the caret.

**Dropping.**

- Dragged content that includes a whole item is refused.
- On an area, a drop has to land inside an item.
- A row, area or callout cannot be dropped as text into an item. A wrapper
  around all of the dragged text does not count.
- A drop that would change more than the inside of one item is cancelled.
- A selection that runs across the edge of an item cannot be dragged.

Dragging a block by its grip is a separate path. Near the top or bottom edge of
an area it lands above or below the area. Rows, boxes with rows and areas never
land on one.

## What was checked

| Check | Result |
| --- | --- |
| Unit tests of `src/views/DataPageView` | 1026 passed |
| `data-page-canvas.spec.ts` and `data-page-canvas-layers.spec.ts`, Chromium, Firefox and WebKit | 13 of 13 passed in each |
| `data-page-canvas-interactions.spec.ts` and `data-page-canvas-text.spec.ts`, Chromium, Firefox and WebKit | Passed, before the last two add bar changes |
| `data-page-rows.spec.ts` and `data-page-row-templates.spec.ts`, WebKit | 10 of 10 passed |
| `data-page-row-templates.spec.ts`, Chromium and Firefox | 6 of 6 passed in each |
| `data-page-rows.spec.ts`, Firefox | 4 of 4 passed |
| Layout controls, dense layout and imported layout specs, Chromium | 17 of 17 passed, before the later canvas fixes |
| Data page specs for writing, keyboard, gadget blocks, gadgets and layout, Chromium | 23 of 23 passed |
| Keyboard only, Chromium | Walked a canvas area and a two column row |
| Real gadgets and a county map, Chromium | Looked at |
| Screen reader | Only WebKit's accessibility tree and the status text were read. Selecting an area or an item says nothing |

**Not checked:**

- Touch.
- VoiceOver, which was not driven.
- A canvas area in the viewer or on a published page.
- A real map under a selected item. A sample block stood in for it.
