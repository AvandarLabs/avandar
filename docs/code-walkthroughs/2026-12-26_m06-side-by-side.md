# Arranging blocks side by side

M06 lets a page author move blocks into rows and stacks, resize columns and block heights, and use the same arrangement actions from the keyboard. The change keeps the saved page valid while the author types, pastes, moves, or removes content.

## From pointer to transaction

A grip starts [startBlockDrag](../../src/views/DataPageView/editor/interactions/startBlockDrag.ts). After a 4 px threshold, it measures the page and source in viewport coordinates with [measurePage](../../src/views/DataPageView/editor/interactions/measurePage.ts). [findDropTarget](../../src/views/DataPageView/layout/findDropTarget/findDropTarget.ts) uses those boxes, the pointer, reading direction, and `BlockMoves.checkMove` to choose a legal target and its landing line. It handles placement above, below, beside, and within columns, including columns stacked by a narrow page.

During movement the label and landing line are view-only preview state: no block is moved in the document. On release at a valid target, [BlockMoves](../../src/views/DataPageView/layout/BlockMoves/BlockMoves.ts) applies the move to one transaction, dispatched with a history boundary so one undo reverses the drop. Escape, a changed document, or a destroyed view cancels the gesture. Only the pointer that started the gesture can finish it. A focused box title is saved and its input loses focus before a move or resize captures its start state. The title and arrangement undo separately. Resizing follows the same principle: [startLayoutDrag](../../src/views/DataPageView/editor/interactions/startLayoutDrag.ts) previews sizes as [LayoutStyles](../../src/views/DataPageView/editor/LayoutStyles.ts) decorations, then commits the final attributes on release as one undo step. Width stops and limits live in [ColumnWidths](../../src/views/DataPageView/layout/ColumnWidths/ColumnWidths.ts).

Three details protect the interaction:

- **Focus:** after a saved drag or resize, the editor regains focus so undo keys work even though the original handle may be gone.
- **Scroll:** edge scrolling remeasures the page and finds the target again, keeping viewport boxes aligned with the pointer.
- **Selection:** [createSelectionMark](../../src/views/DataPageView/editor/nodeViews/createSelectionMark.ts) replaces the default node selection rendering, which otherwise makes a whole row or box natively draggable and competes with the grip.

## Keeping the page valid

[DataPageUpkeep](../../src/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep.ts) appends repairs to document-changing edits, joining the same undo step. [PageRows](../../src/views/DataPageView/layout/PageRows/PageRows.ts) rescales widths to fill a row and unwraps a row reduced to one column when its contents can leave the cell; otherwise it adds a blank column. It also converts boxes that leave columns to the appropriate container type. Upkeep assigns missing or duplicate block and filter IDs, limits list depth, and removes used hints. Undo restores an already valid prior state.

Cutting a selected row or box with locked content leaves the original in place. The clipboard cleaner unwraps partially open column and box wrappers around copied text. A pasted block that cannot fit in its target column lands below the outer block, leaving the original column intact.

[BlockActions](../../src/views/DataPageView/editor/BlockActions/BlockActions.ts) and [keyboard arrangement](../../src/views/DataPageView/editor/createArrangeKeys/createArrangeKeys.ts) share the layout operations and announce changes. Keyboard moves keep the caret or text range with the moved content. Menu actions require a single block. A repeatable action keeps the menu open while its entry is still available. If the entry disappears, focus returns to the editor. Read-only views hide resize handles, lock box titles, and guard drag and resize entry points. Row updates refresh every column separator value for assistive technology, including separators in columns whose widths stay the same.

A row grip names the row, and the add menu offers both Callout and Warning. A warning has its own name and icon in the drag preview. The focusable writing button in [PageHeader](../../src/views/DataPageView/page/PageHeader/PageHeader.tsx) opens a temporary writing field without adding a document node; first text or a parsed paste inserts content above the first block in an undoable edit.

## Extension points

[GadgetViews](../../src/views/DataPageView/gadgets/GadgetViews.ts) supplies gadget labels, icons, and sizing characteristics for future real gadget kinds in M07. M09 can extend the width stops and open-column affordances in `BlockSizes` and `PageRows`; M11 can add picture sizing there. M13 can extend width actions, while M14 can reuse the row, column, stack, and box styling contract for the reader, including narrow-page stacking.

## Verification and limits

The scroll-grip layout runs passed 20 tests each in headless Chromium, Firefox, and WebKit using the local seed harness. Earlier Firefox and WebKit runs of the four layout, gadget, keyboard, and writing specs each passed 21 tests with two Chromium-only input-method simulations skipped. A 200-block Chromium drag preserved gadget draw counts and saved the intended order. WebKit accessibility-tree, focus, and live-region checks provided evidence for keyboard and screen-reader semantics, but did not test spoken VoiceOver output.

The later opening-field and paste follow-up passed 455 DataPageView tests across 50 files and focused seed Chromium checks. These results belong to their respective commits and scopes, not a full rerun of every browser check at the final follow-up commit. Native browser zoom, native operating-system shortcut handling, physical multi-touch, and the full independent issue reproduction suite were not checked. Pointer lifecycle tests dispatch events from two pointer IDs to check that a second pointer cannot end an active gesture. Very dense imported rows can have small pointer targets; an intermittent WebKit menu-focus observation and duplicated short-row coverage remain minor follow-ups. The browser console also contained unrelated local authentication and blocked-request messages.
