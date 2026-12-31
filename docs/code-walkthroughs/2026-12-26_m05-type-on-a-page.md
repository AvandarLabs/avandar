# Typing on a page: development-only Data Page editor

<small>Prepared December 26, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>181</td><td>Insertions (+)</td><td>15,998</td></tr>
> <tr><td>Added</td><td>159</td><td>Deletions (-)</td><td>16</td></tr>
> <tr><td>Deleted</td><td>0</td><td>Net change</td><td>+15,982</td></tr>
> </table>

</small>

## 1. Purpose

Avandar already had a versioned document format for data pages<sup> G5</sup>, but authors had no interactive editor where they could write, format text, paste from Word or Google Docs, insert blocks, interact with live data gadgets<sup>G6</sup>, and save back to that format without losing unsupported blocks. Without a dedicated editing layer, any attempt to type around a live chart or map risked remounting the widget on layout changes, pasting rich HTML could introduce unsafe links or broken Word lists, and saving from an older tab could silently overwrite newer edits.

This change:

- Translates stored data pages<sup> G5</sup> into editable blocks and back while keeping unsupported blocks locked verbatim (§4).
- Keeps edited pages valid by repairing duplicate block or filter IDs, clearing used empty-line prompts, and enforcing list rules after every edit (§5).
- Cleans HTML pasted from Word, Google Docs, and web pages into storable page blocks (§6).
- Adds a searchable `/` insert menu, including from a block's `+` button without adding canceled searches to undo history or storage (§7).
- Keeps live charts and maps mounted across block moves and delete-undo, and prevents typing, pasting, or cutting from overwriting selected blocks (§8).
- Adds a development-only browser editor with autosave that refuses to overwrite newer tab edits, plus opt-in Firefox and WebKit E2E runners (§9).

## Decisions made for you

Made during planning and building so that work could continue. The owner has not
confirmed them.

### PX18. How many heading sizes are offered (2026-12-26)

**Question.** The page format has four levels of heading. How many can someone
choose while writing?

**Chosen.** Three: large, medium and small. A fourth level in pasted or
converted text is kept and drawn, and can be changed to one of the three.

**Why.** The page title is one more level above them. Nothing is lost for text
that comes from elsewhere.

| Also considered | Why not |
| --- | --- |
| All four | Two of them look almost the same, and the choice slows people down |

**Recommendation followed:** yes.

**Affects.** The formatting toolbar and the add menu.

**To change it.** One more entry in two lists.

### PX19. Pasting a table from Word or a web page (2026-12-26)

**Question.** Pages have no tables typed by hand, and pasted text other than
headings, lists, links and emphasis becomes plain text. What happens to a pasted
table?

**Chosen.** One line per table row, with a tab between cells. Tabs and line
breaks look the same in the editor and for readers.

**Why.** No text is lost, a row still reads as a row, and copying it back into a
spreadsheet gives cells again.

| Also considered | Why not |
| --- | --- |
| One line per cell | Nobody can tell which cells belong together |
| Leave the table out and say so | Loses what someone meant to paste |

**Recommendation followed:** yes.

**Affects.** A wide table looks untidy. A table of data belongs in a dataset,
shown as a table block.

**To change it.** One rule for pasting. Pages already written stay as they are.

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

### PX73. Which links a page can hold (2026-12-26)

**Question.** Which kinds of link can a page store?

**Chosen.** Web addresses and email addresses, the same as in comments on cases
today. A pasted link of another kind, such as a phone number, or one that only
works inside the document it came from, keeps its words and loses the link.

**Why.** One rule for the whole app, and it is the rule that keeps harmful links
out. Allowing one more kind later is easy. Taking one away would break pages
that already use it.

| Also considered | Why not |
| --- | --- |
| Phone numbers as well | Useful for a helpline on a phone, but nobody has asked for it, and it can be added later |

**Recommendation followed:** yes.

**Affects.** The link field says "Use a web address or an email address" for
anything else.

**To change it.** Add one kind to one rule. Saved pages stay as they are. A tab
opened before that shows such a text block as locked until it is reloaded.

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

### PX86. Text alignment and the name under a quote (2026-12-26)

**Question.** The page format can store centered or end-aligned text, and who
said a quote. No milestone gives authors a way to set either one. Should a
milestone add it?

**Chosen.** No milestone gets them now. Whether to build them is the owner's
decision, best made before everyone moves to the new editor (M19). Until then a
page keeps and shows both when they come from an old dashboard, but offers no
way to set or change them.

**Since then.** The owner answered on 2026-12-26: both controls are built, and
they come when everyone moves to the new editor (M19).

**Why.** Every milestone can be built without them, the approved design does not
list them, and new pages have neither. Dashboards today do offer both, so from
M19 on people would lose something they have.

| Also considered | Why not |
| --- | --- |
| Add the controls to M05 | More scope, which is the owner's decision, in a milestone that is already well above its planned size |
| Take both out of the page format | Old dashboards would lose their alignment and the names under their quotes |

**Recommendation followed:** none was made.

**Affects.** A name can be written as part of the quote, on a line of its own.

**To change it.** Add the controls to a milestone. The page format already has a
place for both, so nothing stored changes.

## 2. Background technical context

```text
shared/models/DataPage/
└── DataPageDocument/
src/components/
├── layouts/
│   └── AppSlate/
└── RichText/
    ├── SafeLink/
    └── MentionMenu/MentionMenuList/
        └── useEditingAreaComboboxAria.ts   (changed)
src/routes/_auth/$workspaceSlug/
└── page-editor-dev.tsx                     (new)
src/views/
└── DataPageView/                           (new)
    ├── blocks/                             (new)
    ├── document/                           (new)
    ├── editor/                             (new)
    ├── gadgets/                            (new)
    ├── page/                               (new)
    ├── storage/                            (new)
    └── widgets/                            (new)
```

<small>

| Unit | What it is |
| --- | --- |
| `DataPageDocument` | The versioned JSON model for a data page<sup> G5</sup>, including its title, layout metadata, blocks, and validation rules. Every adapter, upkeep pass, and storage helper reads or writes this model. |
| `AppSlate` | The standard workspace page frame with a top toolbar area and main content container. `DataPageEditor`, `DataPageSkeleton`, and `DataPageMessage` render inside it. |
| `SafeLink` | The Tiptap link extension and URL validator shared with case comments that allows only web and email addresses. `createDataPageNodes`, `cleanPastedHtml`, and `useLinkField` enforce links through it. |
| `useEditingAreaComboboxAria.ts` | A React hook shared with the `@` mention menu that applies ARIA combobox attributes to an editor surface while a suggestion popup is open. `SlashMenu` reuses it, and this branch updates it to remove and restore `aria-multiline`. |
| `page-editor-dev.tsx` | The development-only route at `/<workspaceSlug>/page-editor-dev` that throws `notFound()` outside development builds. Lazily mounts `DevDataPageView`. |
| `DataPageView` | The top-level view for loading and editing a data page<sup> G5</sup> in the browser. `DevDataPageView` wires it to browser storage and passes the loaded document into `DataPageEditor`. |
| `DataPageView/blocks` | Shared block presentation styles (`TextBlocks.module.css`) and dedicated locked-block placeholders for `image` (`PictureBlock`) and `canvas` (`CanvasArea`). |
| `DataPageView/document` | The Tiptap node schema and `DataPageEditorAdapter` boundary that convert stored `DataPageDocument` blocks into editor nodes and back. It wraps unsupported blocks in read-only `lockedBlock` nodes so they round-trip unchanged. |
| `DataPageView/editor` | ProseMirror extensions and commands that repair document invariants after edits, clean pasted HTML, run the slash menu<sup> G12</sup> and temporary add line<sup> G1</sup>, and guard selected blocks. `useDataPageEditor` mounts them on the Tiptap instance. |
| `DataPageView/gadgets` | The registry of gadget<sup>G6</sup> renderers this version of the app knows how to draw (`GadgetViews`) and the `isGadgetReadable` check used on load and paste to lock unrecognized gadget kinds. In this branch it registers only the development-only `SampleGadgetView`. |
| `DataPageView/page` | The visible page editor UI: top status bar, editable title, margin block handles<sup> G4</sup>, empty-page starter buttons (`BlankPageChoices`), floating text toolbar, and empty components reserving DOM slots for future header and menu surfaces. `DataPageEditor` wires these components to `useDataPageEditor` and `useDataPageSaving`. |
| `DataPageView/storage` | The `DataPageStore` contract, revision<sup>G11</sup>-checked `localStorage` adapter (`createBrowserDataPageStore`), and debounced autosave controller (`createDataPageSaver`). `useDataPageSaving` uses them to flush edits on tab hide, `pagehide`, and unmount. |
| `DataPageView/widgets` | The off-DOM `WidgetHostRegistry` and React portal layer (`WidgetHostLayer`) that keep live gadget<sup>G6</sup> trees mounted when ProseMirror moves or deletes and undoes a gadget block. `createGadgetNodeView` attaches and detaches each gadget's host element. |

</small>

## 3. Shape of the solution

This section maps the runtime architecture across all six strands so each later section fits into one data flow from browser storage to the editing surface and back.

```mermaid
flowchart TD
  Route["page-editor-dev route<br/>(dev-only, throws notFound outside dev)"]
  Store["createBrowserDataPageStore<br/>reads and writes localStorage<br/>with revision check"]
  View["DataPageView and useLoadedDataPage<br/>handles loading, error, read-only, and ready states"]
  Adapter["DataPageEditorAdapter<br/>converts DataPageDocument to and from Tiptap JSON"]
  Editor["useDataPageEditor and Tiptap Editor<br/>runs upkeep, block guards, paste cleanup, slash menu"]
  Widgets["WidgetHostRegistry and WidgetHostLayer<br/>portals live React gadgets into off-DOM host elements"]
  Saver["useDataPageSaving and createDataPageSaver<br/>debounces, validates, and serializes saves"]

  Route -->|creates workspace-scoped store| Store
  Store -->|loads DataPageReadResult + revision| View
  View -->|mounts DataPageEditor| Editor
  Editor <-->|toEditor on open /<br/>fromEditor on save| Adapter
  Editor -->|attaches and detaches gadget slots| Widgets
  Editor -->|document updates without<br/>temporary add-line edits| Saver
  Saver -->|saves clean DataPageDocument<br/>+ revision| Store
```

> *All editor interactions stay inside Tiptap except live React gadgets<sup>G6</sup> (which mount through portals owned by `WidgetHostRegistry`) and storage I/O (which reads clean documents through `DataPageEditorAdapter`).*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **DataPageReadResult** | The outcome of loading a stored page: ready, read-only newer version, invalid JSON, or load failure. |
> | **DataPageEditor** | The mounted editor shell inside `AppSlate` that wires the Tiptap instance, widget portals, and autosave. |
> | **toEditor / fromEditor** | The adapter methods converting between stored `DataPageDocument` JSON and Tiptap editor nodes. |

The six strands build in dependency order. Section 4 defines the translation boundary and Tiptap node schema that every editing feature assumes. Section 5 layers post-edit invariants (unique IDs, per-block empty-line hints, list depth, list toggling, and grouped metadata undo bursts<sup> G13</sup>) onto that schema, and Section 6 ensures pasted external HTML enters the schema safely. Section 7 builds the slash menu<sup> G12</sup> and temporary add line<sup> G1</sup> on top of the editor transaction pipeline, while Section 8 handles non-text blocks (live gadgets<sup>G6</sup> via `WidgetHostRegistry` and protection rules via `BlockGuards`). Section 9 wraps the editor in revision<sup>G11</sup>-checked storage, serialized autosave, the page UI shell, and the supporting Playwright multi-browser test runner changes (the Playwright runner changes in `playwright.config.ts` and `scripts/test-runners/run-e2e.ts` are independent of runtime code and exist to verify this editor in Firefox and WebKit).

## 4. Converting between stored data pages and Tiptap nodes preserves unsupported blocks and normalizes inline formatting

This first strand establishes the schema and serialization boundary between `DataPageDocument.T` and Tiptap so no other UI module needs to know both representations.

### 4.1 `DataPageEditorAdapter` translates whole documents and isolates unsupported blocks in `lockedBlock` nodes

`DataPageEditorAdapter` in `src/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter.ts` is the sole boundary between `DataPageDocument.T` and Tiptap's `JSONContent`. On load, `toEditor` stores the document's non-block fields (`header`, `style`, `filters`, `fieldLinks`) as attributes on the root `doc` node so ProseMirror's undo history covers title and metadata edits alongside body text. Each block is dispatched through `DataPageBlockAdapters.getByBlockType`.

**File: `src/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter.ts`**

```typescript {5-8,15-21}
function _toEditorBlock(
  block: Readonly<DataPageDocument.Block>,
  place: BlockPlace = "page",
): JSONContent {
  const adapter = DataPageBlockAdapters.getByBlockType(block.type);
  if (!adapter || block.type === "unknown") {
    return { type: "lockedBlock", attrs: { block } };
  }
  const node = adapter.toNode(block as never, {
    place,
    makeNodes: (blocks, innerPlace) => {
      ...
    },
  });
  const sharedFields = Object.entries(block).filter(([name]) => {
    return (SHARED_FIELDS as readonly string[]).includes(name);
  });
  return {
    ...node,
    attrs: { ...node.attrs, id: block.id, ...Object.fromEntries(sharedFields) },
  };
}
```

When a block's type has no registered adapter (such as `image`, `canvas`, `row`, or `container`) or was already parsed as `"unknown"` by `DataPageDocument.fromJson` (for example, an unrecognized gadget<sup>G6</sup> kind filtered by `isGadgetReadable`), `_toEditorBlock` wraps the verbatim block object in `{ type: "lockedBlock", attrs: { block } }`. On save, `_fromEditorBlock` returns `attrs.block` unchanged, so opening and saving a page never drops or mutates blocks this editor does not edit yet.

Shared layout fields (`spaceAbove`, `align`, `wide`) and `id` are attached centrally by `DataPageEditorAdapter` rather than inside individual block adapters, and `fromEditorBlock` omits any shared field whose editor attribute is `null`. `DataPageBlockAdapters` currently registers seven adapters: six in `TextBlockAdapters` (`paragraph`, `heading`, `quote`, `list`, `code`, `divider`) plus `GadgetBlockAdapter` (`gadget`).

### 4.2 `InlineAdapter` and `ListAdapter` canonicalize inline marks and nested list structures

Two focused adapters bridge structural differences between `DataPageDocument` and ProseMirror:

- **`InlineAdapter`** (`src/views/DataPageView/document/InlineAdapter/InlineAdapter.ts`) converts between `DataPageDocument.Inline[]` and ProseMirror `text` / `hardBreak` nodes. When reading back from the editor via `fromNode`, `_makeMarks` sorts marks into a fixed canonical order (`link`, `bold`, `italic`, `underline`, `strike`, `code`), and `_appendInline` merges adjacent text nodes whose serialized mark arrays are identical. As a result, applying bold then italic produces the exact same stored JSON as applying italic then bold, and split text runs do not cause spurious storage diffs.
- **`ListAdapter`** (`src/views/DataPageView/document/blockAdapters/ListAdapter.ts`) bridges the fact that ProseMirror `listItem` nodes wrap each item's line in a `paragraph` child (`paragraph (bulletList | orderedList)*`), whereas `DataPageDocument.ListItem` stores `content: Inline[]` directly on the item along with an optional `hint` (a per-block prompt shown in the editor while the block is empty, never shown to readers) and recursive `lists`. On load, `ListAdapter.toNode` lifts `hint` onto `listItem.attrs.hint` and wraps `content` in a `paragraph`; on save, `ListAdapter.fromNode` unwraps the first child paragraph back into `content` and omits `start` when `null`.

### 4.3 `DataPageStarterKit`, `QuoteBlock`, and `createDataPageNodeAttributes` constrain the Tiptap schema to storable shapes

Because `DataPageDocument` enforces stricter rules than Tiptap's stock `StarterKit`, `createDataPageNodes` (`src/views/DataPageView/document/createDataPageNodes.ts`) tailors every node and attribute to match the stored schema:

- **Heading level shift (`DataPageStarterKit`):** Headings of stored level 1 to 4 render as `<h2>` through `<h5>` with `data-heading="1"`..`"4"` so the page title remains the page's sole `<h1>`. `parseHTML` registers `[data-heading="${level}"]` at priority 60 ahead of plain `h1`..`h4` tags so copying a level-1 heading (rendered as `<h2 data-heading="1">`) inside the editor pastes back as level 1 rather than downgrading to level 2.
- **Ordered list start normalization (`DataPageStarterKit`):** Ordered lists store `start: null` whenever the start number is 1, and a custom `wrappingInputRule` matches `/^(\d{1,9})\.\s$/` with a `joinPredicate` that joins into a preceding ordered list only when `node.childCount + (node.attrs.start ?? 1) === Number(start)`.
- **Inline code mark combination (`DataPageStarterKit`):** `code` overrides `excludes: ""` so inline code can combine with `bold`, `italic`, or `link` marks, matching `DataPageDocument`.
- **Single-block quotes (`QuoteBlock`):** Tiptap's stock `blockquote` wraps arbitrary nested blocks, whereas `DataPageDocument` stores a quote as a single inline textblock with an optional `cite` attribution. `QuoteBlock` (`src/views/DataPageView/document/QuoteBlock.ts`) replaces `blockquote` with `content: "inline*"`, triggers on `/^\s*>\s$/`, and renders `data-cite` so `TextBlocks.module.css` displays stored attribution text via `blockquote[data-cite]::after`.
- **Validated copy/paste attributes (`createDataPageNodeAttributes`):** Shared attributes (`spaceAbove`, `align`, `wide`, `hint`), quote `cite`, and gadget<sup>G6</sup> fields (`kind`, `settings`, `name`, `hideName`, `height`, `pageFilters`, `ownFilters`, `onSelect`) serialize to `data-page-<lowercase-name>` JSON HTML attributes (for example, `data-page-spaceabove` and `data-page-ownfilters`), while block IDs serialize to `data-tile-id` (`PAGE_ID_ATTRIBUTE`). On paste, `parseHTML` validates `wide` directly against `value === true` and validates the remaining attributes using `createFieldCheck`, which passes a synthetic candidate block through `DataPageDocument.fromJson`. Any pasted attribute that fails validation falls back to its default, and `GadgetNode.parseHTML` rejects pasted gadget HTML outright if `kind` or `settings` fails validation or `isGadgetReadable` returns `false`.
- **Un-copyable locked blocks<sup> G8</sup> (`LockedBlockNode`):** `LockedBlockNode` defines `parseHTML: () => []`, so copying and pasting a locked block never duplicates its immutable internal IDs onto the page.
- **Read-only preservation of alignment and attribution (`TextBlocks.module.css`):** Stored `align: "center"` and `align: "end"` render via `[data-page-align='"center"']` and `[data-page-align='"end"']`, `tab-size: 8` with `white-space: break-spaces` preserves tab-separated pasted tables, and `unicode-bidi: plaintext` lets mixed LTR/RTL lines read in their own direction.

## 5. Post-edit repairs keep edited pages storable and unify page-wide undo

Once content is inside Tiptap, arbitrary user edits (typing, splitting, pasting, duplicating, or converting lists) can introduce duplicate IDs, leftover empty-line prompts (`hint`), over-deep lists, or invalid list item shapes. This strand keeps every transaction storable and puts page-level edits such as the title on the same undo stack as body text.

### 5.1 `DataPageUpkeep` repairs duplicate IDs, used empty-line prompts, and list depth inside the triggering undo step

`DataPageUpkeep` (`src/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep.ts`) runs in ProseMirror's `appendTransaction` hook whenever a non-history transaction changes the document. Appended repairs automatically merge into the originating edit's undo step, and history transactions (`tr.getMeta("history$")`) are skipped because undo/redo restores a document that was already valid.

**File: `src/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep.ts`**

```typescript {7-9,11-16,18-20}
function _repair(options: {
  transactions: readonly Transaction[];
  oldState: EditorState;
  newState: EditorState;
}): Transaction | null {
  ...
  _dropUsedHints({ tr, oldDoc: oldState.doc, mapping });
  limitListDepth(tr);
  const newNodes = _getNodesWithIds(tr.doc);
  ...
  _getNodesWithIds(oldState.doc).forEach(({ node, position }) => {
    const mapped = mapping.mapResult(position, 1);
    if (!mapped.deleted && nodeAt.get(mapped.pos)?.eq(node)) {
      preserved.add(mapped.pos);
    }
  });
  ...
  const nodes = [...preservedNodes, ...otherNodes];
  _assignIds({ tr, nodes });
  _assignFilterIds({ tr, nodes });
  return tr.docChanged ? tr : null;
}
```

The ordering in `_repair` protects existing references (comments, links, and live widget hosts):

1. **`_dropUsedHints`** finds blocks that had a non-null `hint` and were blank in `oldState.doc`, maps their positions forward, and clears `hint` to `null` if the block now contains text. While a block remains blank, `DataPagePlaceholder` (`src/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions.ts`) displays that stored `hint` as the block's empty-line prompt via `data-placeholder`.
2. **`limitListDepth`** (`src/views/DataPageView/editor/limitListDepth/limitListDepth.ts`) scans top-level lists and flattens any nested list subtree deeper than `MAX_DATA_PAGE_LIST_DEPTH` (100), retaining all item lines in document order. Separately, `DataPageStarterKit` guards the `Tab` shortcut with `canSinkListItemWithinDepth` so manual indenting cannot exceed 100 levels.
3. **Preserved-first ID deduplication (`_assignIds` and `_assignFilterIds`):** `_assignIds` initializes `takenIds` from immutable IDs inside all `lockedBlock` nodes (via `DataPageDocument.getIds(_getLockedPage(tr.doc))`), and `_assignFilterIds` initializes its own `takenIds` from page-level filters (`tr.doc.attrs.filters`) plus `_getLockedFilterIds(tr.doc)` for locked unreadable gadgets<sup>G6</sup>. Both passes then visit unchanged `preservedNodes` before `otherNodes`.

**Worked example.** Suppose a page holds a locked block<sup> G8</sup> with ID `"lock-1"` and an existing gadget<sup>G6</sup> at position 1 with `id: "g-1"` and `ownFilters: [{ id: "f-1" }]`. The user pastes a copy of that gadget at position 0 (above the original). `oldState.doc`'s gadget at position 1 maps forward to position 2 and satisfies `.eq(node)`, so it lands in `preservedNodes`, while the newly pasted copy at position 0 lands in `otherNodes`. Even though the copy sits earlier in document order, `_assignIds` and `_assignFilterIds` visit the original at position 2 first (reserving `"g-1"` and `"f-1"`), and then rewrite position 0 to fresh UUIDs. Without preserved-first ordering, pasting above a gadget would steal the original gadget's ID and unmount its live widget host.

`splitDataPageBlock` (`src/views/DataPageView/editor/splitDataPageBlock.ts`) complements upkeep on Enter: when splitting a block in two, it clears `id`, `spaceAbove`, `hint`, and `cite` from the newly created half (keeping them on the second half if the user pressed Enter at the start of a line so the existing text keeps its block ID), and `DataPageUpkeep` then assigns a fresh UUID to the cleared half.

### 5.2 `insertDataPageBlock`, `removeDataPageBlock`, and `joinUndoBurst` protect locked IDs and unify page-wide undo

- **`insertDataPageBlock`** (`src/views/DataPageView/editor/insertDataPageBlock.ts`) replaces a blank paragraph at `position` or inserts below a non-empty block, climbing to the parent block if the container rejects the node type. When inserting a block that contains a `lockedBlock`, `_hasLockedInsertionProblem` runs a speculative `Transform` and refuses insertion (returning `undefined`) if it would duplicate any locked block<sup> G8</sup> ID, locked filter ID, or introduce any new `DataPageDocument.getStorageProblems` error.
- **`removeDataPageBlock`** (`src/views/DataPageView/editor/removeDataPageBlock.ts`) deletes the block at `position`, or replaces it with a fresh blank paragraph when it is the sole child of its parent so the document never violates `content: "pageBlock+"`.
- **`dataPageAttributes` and `joinUndoBurst`** (`src/views/DataPageView/editor/dataPageAttributes.ts`, `src/views/DataPageView/editor/joinUndoBurst/joinUndoBurst.ts`) update root `doc` attributes (`header`, `style`, `filters`, `fieldLinks`) through normal ProseMirror transactions. Passing a `burst` key (such as `"title"` from `PageTitle`) routes the transaction through `joinUndoBurst`, which attaches ProseMirror's `"composition"` metadata with a synthetic burst ID starting at `1_000_001` (`FIRST_BURST_ID + 1`). Consecutive edits with the same burst name within `BURST_PAUSE_MS` (800 ms) whose `tr.before` matches the previous burst's `tr.doc` share that composition ID and collapse into one undo step; changing burst name, pausing past 800 ms, or making an intervening document edit calls `closeHistory(tr)` to start a new step.

### 5.3 `toggleDataPageList`, `leaveLists`, and `joinAdjacentListItem` enforce the single-paragraph list item schema

ProseMirror's stock list toggle can combine multiple selected paragraphs into one `listItem`, which `DataPageStarterKit` forbids (`content: "paragraph (bulletList | orderedList)*"`). Three helpers replace stock list behavior:

- **`toggleDataPageList`** (`src/views/DataPageView/editor/toggleDataPageList/toggleDataPageList.ts`) branches into three cases:
  1. Every selected textblock is already in a list of the requested kind (`bulletList` or `orderedList`): calls `leaveLists(tr)` to lift them out.
  2. `_findContainingLists` identifies containing lists of the opposite kind (handling `AllSelection` when the document holds a single top-level list, list ranges whose first item line is selected, or child lists under a `listItem`): converts each matching list in place with `setNodeMarkup` (preserving `id`, `align`, and `spaceAbove`, resetting `start: null` for `orderedList`) and joins compatible neighbors via `_joinLists` when alignment matches, the right list has no `spaceAbove`, and (for `orderedList`) the right list either has no explicit `start` or continues the left list's count.
  3. Mixed or non-list selection: calls `leaveLists(tr)`, converts each selected block to a `paragraph`, and wraps each paragraph individually from bottom to top via `_wrapLines`, joining adjacent lists after each wrap.
- **`leaveLists` and `liftListItemsOneLevel`** (`src/views/DataPageView/editor/leaveLists.ts`) run ProseMirror's `liftListItem` first. When lifting a nested item whose parent `listItem` has another sibling list *after* the nested item's list, stock `liftListItem` returns `false` because it cannot split across trailing sibling lists. `_liftWithTrailingLists` handles that case by constructing `newParent` (holding items before the lifted item) and `newItem` (holding the lifted item's children, any remaining suffix items of its list, and the parent's trailing lists), replacing the parent `listItem` with `[newParent, newItem]`, and remapping the selection's `anchor` and `head` through `_mapLiftedPosition`.
  - **Worked example.** Suppose outer item `"A"` contains a nested bullet list `[ "B1", "B2" ]` followed by a nested ordered list `[ "1. C1" ]`, and the caret is in `"B1"`. Stock `liftListItem` fails because `[ "1. C1" ]` follows the bullet list inside `"A"`. `_liftWithTrailingLists` replaces `"A"` with two sibling outer items: `"A"` (now with no child lists) followed by `"B1"` carrying nested bullet `[ "B2" ]` and nested ordered `[ "1. C1" ]`, mapping the caret inside `"B1"` cleanly.
- **`joinAdjacentListItem`** (`src/views/DataPageView/editor/joinAdjacentListItem/joinAdjacentListItem.ts`) handles Backspace at offset 0 of a sibling item (when the previous item has no nested child lists) and Delete at the end of a childless item by calling `state.tr.join(boundary, 2)`, merging the two items' paragraphs into one instead of leaving an empty item shell.

## 6. Pasted HTML cleanup normalizes external markup from Word, Google Docs, and web pages into storable blocks

External clipboard HTML from Microsoft Word, Google Docs, and web pages does not match `DataPageDocument`'s block and inline schema. Rather than expecting ProseMirror's HTML parser to recover nested Word lists or tab-delimited tables from raw clipboard markup, `useDataPageEditor` wires `cleanPastedHtml` (`src/views/DataPageView/editor/cleanPastedHtml/cleanPastedHtml.ts`) into ProseMirror's `transformPastedHTML` hook as an ordered DOM pipeline.

**The structural fact:** ProseMirror's `data-pm-slice` attribute tells the editor how to splice copied fragments, and Word encodes list hierarchy not with nested `<ol>`/`<ul>` tags but with flat `<p style="mso-list:l0 level2 lfo1">` paragraphs carrying synthetic bullet/number `<span>` markers. If `cleanPastedHtml` ran stock DOM parsing first, or stripped `data-pm-slice` blindly, internal page copies would lose exact block boundaries and Word lists would collapse into plain paragraphs with literal bullet characters. The pipeline therefore inspects slice metadata first, normalizes Word lists before image and tag rewrites, and restores slice wrapping at the end.

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 360}}}%%
flowchart TD
  S1["1. Detect and strip data-pm-slice<br/>record hadSlice and isClosedCandidate"]
  S2["2. Remove DROPPED_SELECTOR elements<br/>script, style, del, Word comments and footnotes"]
  S3["3. convertWordLists(body)<br/>join item paragraphs and rebuild nested ol/ul"]
  S4["4. Replace img with trimmed alt text"]
  S5["5. Unwrap false bold and unsafe links<br/>Google Docs b wrapper and non-web/email a tags"]
  S6["6. Clamp h5 and h6 to h4<br/>preserving data-heading='4'"]
  S7["7. Convert tables innermost-first<br/>caption and tr rows into tab-separated p lines"]
  S8["8. Split blockquotes and flatten li headings<br/>one blockquote per p; li first-child to p"]
  S9["9. _restoreSliceWrapper<br/>re-attach closed slice or pre-wrap div"]

  S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> S8 --> S9
```

> *Steps 1 and 9 bracket the DOM rewrites so clean internal editor copies keep closed-slice semantics while rewritten pastes retain whitespace for tab-separated table rows.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **data-pm-slice** | ProseMirror's clipboard attribute encoding whether copied HTML represents whole blocks or an inline fragment. |
> | **hadSlice / isClosedCandidate** | Flags recording whether the pasted HTML carried `data-pm-slice` and stayed free of structural rewrites. |
> | **DROPPED_SELECTOR** | CSS selector matching non-content elements (`script`, `style`, `del`, Word comments and footnotes) stripped before conversion. |
> | **data-heading='4'** | Marker on this editor's rendered level-4 heading (`<h5>`) so Step 6 preserves it while clamping external `<h5>`/`<h6>`. |

### 6.1 Ordered steps of `cleanPastedHtml`

#### Step 1. Slice inspection and `data-pm-slice` removal

`cleanPastedHtml` parses `html` via `DOMParser` and locates elements with `data-pm-slice`. When any exist (`hadSlice`), it removes whitespace-only text nodes and comments directly under `body` so the root child check is exact. `isClosedCandidate` is `true` only when the first slice equals `"0 0 []"` (ProseMirror's encoding for open depth 0 on both ends, meaning complete whole blocks rather than a partial inline fragment) and the body contains no `[data-page-locked]`, `table`, `blockquote p`, or `[style*='mso-list']`. All `data-pm-slice` attributes are then removed so intermediate DOM moves do not leave stale slice attributes on rewritten children. Without this step, a transformed table or multi-paragraph quote copied from another ProseMirror editor would keep a stale slice header and paste malformed structure.

#### Step 2. `DROPPED_SELECTOR` removal

Deletes `script`, `style`, `template`, `title`, `del`, Word comment/footnote containers (`[style*='mso-element:comment']`, `[style*='mso-element:footnote']`), and Word footnote/comment anchor references (`a[href^='#_ftn']`, `a[name^='_ftn'][href*='#_ftn']`, `a[style*='mso-footnote-id']`, `a[href^='#_msocom']`). Running this before list and table conversion prevents deleted tracked-change text (`<del>`) or footnote markers from leaking into rebuilt list items or table cells.

#### Step 3. `convertWordLists(body)`

Defined in `src/views/DataPageView/editor/cleanPastedHtml/convertWordLists.ts`, this sub-pipeline first joins consecutive `<p>` children inside Word `<li>` elements with `<br>` (`_joinWordItemParagraphs`) because `DataPageDocument` allows one paragraph per list item. It then collects both loose `mso-list` paragraphs/headings and flat Word-tagged HTML lists (`_collectWordListBlocks`), strips `mso-list:ignore` marker spans inside native `<ol>`/`<ul>` items, groups contiguous siblings sharing a compatible `listKey` (`l<n> lfo<m>`, ignoring comment, whitespace, empty-alt-image, and empty-or-ignorable `<span>` nodes between them), and recursively nests entries by `level` into `<ol>`/`<ul>` elements (`_buildLists`). Ordered vs unordered is detected from the marker text (`COUNTED_MARKER_PATTERN`), and loose starting paragraphs preserve explicit decimal starts other than `1` (`_readStartMarker`). It runs before Step 4 (`_convertImage`) because Word list entries can sit beside decorative images whose `alt` text would otherwise become content siblings breaking neighbor grouping.

#### Step 4. `_convertImage`

Replaces every `<img>` element with its trimmed `alt` attribute text (or an empty string if absent). Pages in this editor do not yet support editable inline or pasted images, so preserving meaningful alt text avoids silent loss of labeled graphics without injecting un-storable nodes.

#### Step 5. Unwrapping `_isFalseBold` and `_isDeadLink`

Unwraps `<b>` elements whose inline style contains `font-weight: normal` or `font-weight: 400` (Google Docs wraps every copied fragment in a non-bold `<b>` tag, while Word's `mso-bidi-font-weight:normal` does not match the anchored regex `(?:^|;)\s*font-weight:\s*(?:normal|400)`). Then unwraps `<a>` elements for which `getSafeLinkHrefFromInput` returns `undefined` (such as `tel:`, `javascript:`, or `#anchor` internal document links), keeping the link's text while removing the link mark.

#### Step 6. `_makeLevel4`

Replaces `h5:not([data-heading="4"])` and `h6` with `<h4>`, leaving our own rendered level-4 headings (`<h5 data-heading="4">`) untouched so internal copy/paste preserves level 4 while external h5/h6 clamp to the format's deepest heading level.

#### Step 7. `_convertTable` (innermost-first)

Iterates `[...body.querySelectorAll("table")].reverse()` so nested tables convert before their enclosing cells. Inside each table, `<br>` becomes `" "` and block elements inside cells get surrounding spaces so concatenated words do not fuse; each `<tr>` becomes `<p style="white-space: pre-wrap">` with cells joined by `"\t"`, preceded by a `<p>` for any `<caption>`. Setting `white-space: pre-wrap` is required so ProseMirror's parser does not collapse `"\t"` into a single space.

#### Step 8. `_splitQuote` and `_makeParagraph`

Processes `<blockquote>` elements innermost-first so multi-paragraph quotes (excluding paragraphs inside nested lists) become sibling `<blockquote>` elements (one per paragraph), unwrapping any outer quote that now holds block children (`blockquote, ul, ol, h1..h4, pre, hr`). Finally, replaces any `h1..h4` or `blockquote` that is the first child of an `<li>` with a `<p>` so list items conform to `content: "paragraph (bulletList | orderedList)*"`.

#### Step 9. `_restoreSliceWrapper`

If `isClosedCandidate` still holds and `body` starts with an element child (`body.firstElementChild && body.firstChild === body.firstElementChild`), re-attaches `data-pm-slice="0 0 []"` to `body.firstElementChild` so clean internal block copies (single or multiple blocks) paste as whole blocks. Otherwise, if `hadSlice` was true, wraps `body`'s children in `<div style="white-space: pre-wrap">` so tabs and spaces inside partial ProseMirror copies survive parsing.

### 6.2 Worked trace of Word clipboard HTML

Given clipboard HTML copied from Word:

```html
<p style="mso-list:l0 level1 lfo1"><span style="mso-list:ignore">1. </span>Review <a href="tel:555">call</a> and <a href="mailto:a@b.org">mail</a><a href="#_ftn1">[1]</a></p>
<p style="mso-list:l0 level2 lfo1"><span style="mso-list:ignore">· </span>Detail</p>
<table><tr><td>Region</td><td>Cases</td></tr><tr><td>North</td><td>12</td></tr></table>
```

Step 2 strips `<a href="#_ftn1">[1]</a>`. Step 3 reads `level1` (`1.` -> ordered) and `level2` (`·` -> unordered) under `l0 lfo1`, removes both `mso-list:ignore` spans, and emits `<ol><li><p>Review ...</p><ul><li><p>Detail</p></li></ul></li></ol>`. Step 5 unwraps `<a href="tel:555">call</a>` to plain `call` while keeping `<a href="mailto:a@b.org">mail</a>`. Step 7 turns the table into two `<p style="white-space: pre-wrap">` paragraphs holding `Region\tCases` and `North\t12`.

### 6.3 Clean internal copies preserve block boundaries and tabs

Steps 1 and 9 re-apply `data-pm-slice="0 0 []"` only when no structural rewrite (`table`, `blockquote p`, `mso-list`, or `[data-page-locked]`) occurred, and Step 6's `:not([data-heading="4"])` selector prevents our shifted `<h5 data-heading="4">` from being mistaken for an external `<h5>`.

### 6.4 Unsupported schemes and structural traps never reach the document schema

Step 5 delegates link filtering to the same `getSafeLinkHrefFromInput` validator used by `SafeLink` and `useLinkField`, Step 3 and Step 8 guarantee every `<li>` starts with a `<p>`, and Step 2 removes hidden Word metadata before text extraction.

`convertWordLists` deliberately leaves pure native `<ol>`/`<ul>` groups untouched when no loose `mso-list` paragraph is in the group, because ProseMirror already parses native HTML lists directly.

## 7. The slash menu inserts blocks while keeping canceled plus-handle searches out of undo history and storage

Authors can insert blocks either by typing `/` directly in text or by clicking the `+` **Add below** handle beside any block. Typing `/` is already an ordinary edit, whereas clicking `+` must open the same searchable menu without polluting undo history, wiping pending redo, or saving a stray `"/"` to storage if the author cancels. This strand implements both entry points.

### 7.1 `InsertItems` ranks searchable block options and `SlashMenu` wires accessible combobox semantics

`InsertItems` (`src/views/DataPageView/editor/InsertItems/InsertItems.ts`) merges `TextInsertItems` (9 items: `Text`, `Large heading`, `Medium heading`, `Small heading`, `Bulleted list`, `Numbered list`, `Quote`, `Code`, `Divider`) with addable entries from `GadgetViews.all` (`canAdd !== false`; `SampleGadgetView` sets `canAdd: false`, so the menu currently offers only the 9 text items). `InsertItems.find` ranks matches in three tiers: `0` if the translated label starts with the query, `1` if a later word in the label starts with the query, and `2` if a translated keyword word starts with the query. `InsertItems.suggested` returns up to 6 items flagged `isSuggested: true` (currently **Large heading** and **Bulleted list**) for the empty-page **Start with** buttons (`BlankPageChoices`, §9.2).

`createSlashMenuExtension` (`src/views/DataPageView/editor/SlashMenu/createSlashMenuExtension.ts`) mounts `@tiptap/suggestion` on `"/"` with `allowSpaces: true` (so multi-word names like `"Large heading"` match), disabled inside code blocks and gated by `_isSearch(query)`: a query starting with whitespace is never a search (so `"and / or"` stays plain text), and a query with two spaces (`/\s.*\s/`) remains a search only while `_findItems(query).length > 0`.

`SlashMenu` (`src/views/DataPageView/editor/SlashMenu/SlashMenu.tsx`) renders a Mantine `Combobox` anchored to the suggestion's `clientRect` while editor focus stays on ProseMirror's editing surface. It reuses `useEditingAreaComboboxAria` (`src/components/RichText/MentionMenu/MentionMenuList/useEditingAreaComboboxAria.ts`), which this branch updates to temporarily remove `aria-multiline` when switching the editing area to `role="combobox"` and restore both `role` and `aria-multiline` on unmount (verified in `MentionMenuList.accessibility.test.tsx`), because `aria-multiline` is invalid on `role="combobox"`. When the editing area blurs to anything outside `[data-slash-menu]`, `_createSlashSearchDecorationPlugin` exits the suggestion cleanly.

### 7.2 `AddLine` isolates plus-handle searches from history and promotes lasting edits in two steps

`AddLine` (`src/views/DataPageView/editor/SlashMenu/AddLine/AddLine.ts`) and `addLineHistory.ts` track the active temporary line per `EditorView` in a `WeakMap<EditorView, OpenAddLine>`.

```mermaid
---
config:
  layout: elk
---
stateDiagram-v2
  [*] --> Closed
  Closed --> Untouched : AddLine.open() inserts '/'<br/>(addToHistory false)
  Untouched --> TemporaryQuery : search edit inside add line<br/>(addToHistory false)
  Untouched --> Closed : cancel() or close() removes<br/>line or restores blank+hint
  TemporaryQuery --> Closed : cancel() removes temporary<br/>search without history
  Untouched --> Chosen : prepareForChoice() removes<br/>line, _chooseItem inserts<br/>block (1 undo step)
  TemporaryQuery --> Chosen : prepareForChoice() removes<br/>line, _chooseItem inserts<br/>block (1 undo step)
  TemporaryQuery --> Promoted : non-search edit or close()<br/>with text -> revert to preDoc<br/>(no history), commit finalDoc<br/>(1 undo step)
  Chosen --> Closed
  Promoted --> Closed
```

> *Opening, filtering, and canceling a plus-handle search stay completely outside ProseMirror's history stack so pending redo survives; only choosing a block or promoting non-empty text enters history.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **addToHistory false** | ProseMirror transaction metadata that keeps the edit off the undo stack and preserves pending redo. |
> | **prepareForChoice() / _chooseItem** | Helpers that strip the temporary search line without history and insert the chosen block as one undo step. |
> | **preDoc** | The document state with the temporary add line<sup> G1</sup> removed, computed before promotion<sup>G9</sup>. |
> | **finalDoc** | The document state holding the user's lasting text after a non-search edit or close. |

When a user clicks **Add below** (`+`) on a block:

1. **Opening (`AddLine.open`):** If the target block is already a blank paragraph, `AddLine` reuses it (`isNew: false`, saving `originalHint`) and inserts `"/"`; otherwise it inserts a new paragraph below (`isNew: true`) with `"/"`. The transaction carries `ADD_LINE_META` and `addToHistory: false`. `useDataPageSaving` checks `AddLine.isTemporaryTransaction(transaction)` so the saver neither marks the page dirty nor includes the temporary search when `AddLine.getCleanDoc(view)` runs.
2. **Filtering (`_filterAddLineTransaction`):** While an `OpenAddLine` is active, `AddLine.createPlugin`'s `filterTransaction` inspects every non-history, non-temporary document transaction via `getLineEditKind`. Edits confined to the add line<sup> G1</sup> that leave a single unmarked text node starting with `"/"` and passing `isSearch` are classified `"search"`: they set `hasTemporaryQuery = true` and stamp `ADD_LINE_META` + `addToHistory: false`.
3. **Choosing or canceling:** Clicking/pressing Enter on a menu item calls `AddLine.prepareForChoice`, which strips the temporary line without history (when the suggestion range matches the full add-line text) and returns the clean target position so `_chooseItem` inserts the chosen block with `closeHistory(tr)` as a single undo step. Pressing `Mod-z` while the add line<sup> G1</sup> is open is intercepted by `createSlashMenuExtension` to run `AddLine.cancel` and `exitSuggestion`, restoring the previous selection and blank-line hint<sup> G3</sup> without touching real undo history.
4. **Promoting lasting text (`_promoteLine`):** If the user makes an edit touching the add line<sup> G1</sup> that stops being a search (such as typing non-matching multi-space text, pasting into the line, or editing across the line and surrounding text), or blurs/escapes after typing a non-empty query, `AddLine` promotes the line into real document history. Edits that do not touch the add line at all are classified `"outside"` and pass through without triggering promotion<sup>G9</sup>.

**File: `src/views/DataPageView/editor/SlashMenu/AddLine/AddLine.ts`**

```typescript {7-9,11-14,16-20,22-23}
function _promoteLine({
  view,
  line,
  preDoc,
  keepClosed,
}: PendingPromotion & { view: EditorView; keepClosed: boolean }): void {
  openLines.delete(view);
  const finalDoc = view.state.doc;
  const finalSelection = view.state.selection;
  ...
  const revert = applyDocDiff({ tr: view.state.tr, targetDoc: preDoc })
    .setMeta(ADD_LINE_META, true)
    .setMeta("addToHistory", false)
    .setMeta(PROMOTE_META, null);
  ...
  view.dispatch(revert);
  const commit = applyDocDiff({
    tr: view.state.tr,
    targetDoc: finalDoc,
  }).setMeta(PROMOTE_META, null);
  ...
  commit.setSelection(Selection.fromJSON(commit.doc, finalSelection.toJSON()));
  view.dispatch(commit);
}
```

**Worked example.** Suppose paragraph 0 reads `"Intro"` and the user clicks `+` beside it (`isNew: true`, inserting paragraph 1 with `"/"`), types `"notes"` (`"/notes"`, `hasTemporaryQuery: true`, no history entries), and clicks outside so `onExit` calls `AddLine.close`. `AddLine.close` computes `preDoc` by removing paragraph 1 (`[Paragraph("Intro")]`), then calls `_promoteLine`: `revert` diffs the document back to `preDoc` with `addToHistory: false`, and `commit` diffs `preDoc` to `finalDoc` (`[Paragraph("Intro"), Paragraph("/notes")]`) as a normal history transaction. Pressing Undo once now returns cleanly to `[Paragraph("Intro")]` without ever showing intermediate `"/n"`, `"/no"` states.

This two-step history mechanism has several known edge cases documented in Section 12 (for example, redo during an active search, closing within the history grouping delay, and cross-block deletions spanning the temporary line).

## 8. Live gadgets stay mounted across moves and delete-undo, while selection guards prevent accidental block loss

Live data widgets (charts, maps, tables) maintain expensive internal state such as zoom level, scroll position, and React hooks. In ProseMirror, moving a block, changing surrounding structure, or deleting and undoing a block destroys and recreates its `NodeView`. This strand separates live gadget<sup>G6</sup> lifecycles from ProseMirror's DOM and protects non-text blocks from destructive keyboard, clipboard, and input-method events.

### 8.1 `WidgetHostRegistry` and `WidgetHostLayer` preserve live gadget DOM trees across moves and delete-undo

`createWidgetHostRegistry` (`src/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry.ts`) owns one focusable `<div data-gadget-host="<id>" tabindex="-1">` per gadget<sup>G6</sup> block ID outside ProseMirror's DOM. `WidgetHostLayer` (`src/views/DataPageView/widgets/WidgetHostLayer.tsx`) subscribes via `useSyncExternalStore` and renders `createPortal(<WidgetHostContent block={block} />, element, block.id)` into each host element. Because each portal is keyed by `block.id`, React never unmounts the widget when ProseMirror moves or recreates the node view.

```mermaid
---
config:
  layout: elk
---
stateDiagram-v2
  [*] --> Attached : attach(block, slot)<br/>creates host div and<br/>appends into slot
  Attached --> Attached : update(block) notifies<br/>subscribers only when<br/>shallow fields differ
  Attached --> Attached : move re-attaches same<br/>host div to new slot<br/>and restores scroll
  Attached --> Parked : detach(id, slot) moves<br/>host div to off-screen inert<br/>parking lot (FIFO cap 5)
  Parked --> Attached : undo calls attach(block,<br/>newSlot) and restores<br/>descendant scroll
  Parked --> Evicted : oldest parked host evicted<br/>when parked count exceeds 5
  Parked --> Evicted : clearParked() on editor<br/>destroy removes<br/>parking lot
```

> *Detached hosts stay mounted in an off-screen `600x400` `inert` container (`aria-hidden="true"`) so layout and scroll survive undo without blocking page interaction.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **slot** | The container `<div>` inside a gadget's<sup>G6</sup> ProseMirror node view where its host element mounts. |
> | **parking lot** | The off-screen `inert` container holding recently detached gadget<sup>G6</sup> hosts so undo re-attaches them without remounting. |
> | **FIFO** | First-in, first-out eviction order used once more than 5 detached gadget<sup>G6</sup> hosts are parked. |

Four implementation details keep widget state and scroll positions intact across transactions:

- **Deferred notifications (`_queueEmit`):** ProseMirror creates and destroys node views during transactions that can overlap React rendering; `_queueEmit` updates `state.snapshot` synchronously and notifies subscribers in a coalesced `queueMicrotask`.
- **Scroll restoration (`_keepScroll`):** Browsers reset `scrollLeft` and `scrollTop` whenever a DOM element is moved between parents. Both `_attach` and `_detach` record non-zero scroll offsets across all descendants before calling `appendChild`, and restore them in a `queueMicrotask` after the editor mounts the new slot.
- **Strict-mode safe teardown (`useDataPageEditor`):** In development, React Strict Mode constructs and destroys a throwaway editor immediately. `useDataPageEditor` schedules `queueMicrotask(widgetHosts.clearParked)` in `onDestroy` so only hosts that no active editor re-attached are evicted.
- **Render isolation (`_isSameBlock` and `EditorGadget`):** `createWidgetHostRegistry.update` compares block keys by object identity (`before[key] === after[key]`), and `EditorGadget` is wrapped in `React.memo` with a `useCallback`-stabilized `onChange` from `WidgetHostContent` (which calls `updateGadgetBlock`), so typing in surrounding paragraphs triggers zero gadget<sup>G6</sup> re-renders.

`GadgetViews` (`src/views/DataPageView/gadgets/GadgetViews.ts`) registers readable gadget<sup> G10</sup> renderers; in this diff, only `SampleGadgetView` (gated behind `import.meta.env.DEV`, `canAdd: false`) is registered, rendering `SampleGadget` with a DOM draw counter and button press counter used by E2E tests to assert zero remounts.

### 8.2 `createGadgetNodeView` and `LockedBlockNodeView` handle selection, Safari clipboard routing, and locked placeholders

`createGadgetNodeView` (`src/views/DataPageView/editor/nodeViews/createGadgetNodeView/createGadgetNodeView.ts`) creates a `contentEditable="false"` wrapper containing a clickable selection border and a `slot` div where `widgetHosts.attach` mounts the host element:

- Clicking the border calls `event.preventDefault()` and `selectDataPageBlock(view, position)` so focus selects the block rather than dropping a caret into neighboring text. Pressing Escape inside the slot also selects the gadget<sup>G6</sup> block.
- `selectNode` and `deselectNode` toggle `"ProseMirror-selectednode"` manually instead of relying on ProseMirror's default behavior, and `GadgetNode` sets `draggable: false`, so browser drag-and-drop never hijacks panning inside a map or dragging inside a table.
- `stopEvent` stops events inside the gadget<sup>G6</sup> from reaching ProseMirror *except* clipboard events (`cut`, `copy`, `paste`) when `view.hasFocus()` is true and `document.getSelection()?.anchorNode` is outside `dom` (`_isForPage`), working around Safari routing clipboard events to an element inside a selected gadget even when the ProseMirror selection wraps the gadget.

`LockedBlockNodeView` (`src/views/DataPageView/editor/nodeViews/LockedBlockNodeView/LockedBlockNodeView.tsx`) routes locked `image` blocks to `PictureBlock`, `canvas` blocks to `CanvasArea`, and all other locked blocks<sup> G8</sup> to `LockedBlockView` (which shows a lock icon and `"This part can't be changed here. It's kept as it is."`). Both `PictureBlock` and `CanvasArea` currently delegate to `LockedBlockView`, establishing dedicated extension seams for later image and canvas milestones.

### 8.3 `BlockGuards` and `createBlockSelectionKeys` protect selected blocks from accidental loss

`BlockGuards` (`src/views/DataPageView/editor/BlockGuards/BlockGuards.ts`) runs at priority `1000` (ahead of stock editing shortcuts) whenever a whole block is selected (`NodeSelection` on a block) or a range selection spans a `gadget` or `lockedBlock` (`hasKeptBlock`). In this schema, an atom block<sup> G2</sup> is any indivisible non-text block (`gadget`, `lockedBlock`, or `horizontalRule` divider), while a kept block<sup> G7</sup> is specifically a `gadget` or `lockedBlock` that a range selection cannot overwrite, delete, or cut:

- **Typing and `beforeinput`:** `handleTextInput` returns `true` on guarded selections, and `_ignoreInput` prevents `insert*` input events (dictation, emoji pickers, spelling fixes) on guarded selections as well as `delete*` input events on range selections spanning kept blocks<sup> G7</sup>.
- **IME composition refusal (`_refuseComposition`):** Browsers do not allow canceling `compositionstart`, so typing with an input method while a block is selected would write into adjacent text. `_refuseComposition` sets `view.dom.contentEditable = "false"` and restores `view.editable` plus the previous `NodeSelection` or range selection on the next macrotask (`setTimeout`), aborting the composition cleanly.
- **Paste below (`_pasteBelow`):** Pasting while a guarded block is selected inserts a new paragraph below the selected block (or after the enclosing top-level block if the parent container cannot hold the pasted node types) and replaces inside that paragraph rather than replacing the selected block.
- **Copy instead of cut (`_copyInsteadOfCut`):** Cutting a selected atom block<sup> G2</sup> or a range containing a kept block<sup> G7</sup> prevents the default cut, serializes the selection onto `event.clipboardData`, leaves the block on the page, and shows the toast `"Copied. It stays here until you delete it."` via `notifySuccess`. Because `_copyInsteadOfCut` checks `selected?.node.isAtom` alongside `hasKeptBlock`, cutting a standalone `lockedBlock` also shows that copy toast even though `LockedBlockNode` defines `parseHTML: () => []` and pasting inserts nothing, and cutting a standalone `horizontalRule` divider copies it with the toast whereas cutting a range that includes a divider deletes the divider normally.
- **Two-step delete (`_deleteTowards` and `_selectNeighbor`):** Pressing Backspace/Delete immediately adjacent to a non-empty textblock's boundary selects the neighboring atom block<sup> G2</sup> (`NodeSelection`) instead of deleting it on the first press; pressing Backspace/Delete again on the selected block removes it via `removeDataPageBlock`.
- **Enter and Escape navigation:** `createBlockSelectionKeys` (`priority: 10`, after menus and toolbars) binds `Escape` to select the enclosing block around the caret and `Tab` on a selected gadget<sup>G6</sup> to focus its first focusable control (`onEnterGadget`). In `BlockGuards`, `Enter` moves the caret to the end of a selected text block (`_editText`) or inserts a new blank paragraph below a selected atom block<sup> G2</sup> (`_startTextBelow`). In this diff, `BlockMenu` returns `null` and container blocks (`row`, `callout`, `canvas`) are not editable yet, so `Escape` currently selects one block level and does not climb further.

## 9. Browser storage with revision checks, the development editor shell, and opt-in cross-browser E2E runners

This final strand connects the editor to storage, wraps it in the workspace UI shell, and adds cross-browser Playwright configuration for testing the editor in Chromium, Firefox, and WebKit.

### 9.1 `createBrowserDataPageStore` and `createDataPageSaver` serialize saves with revision checks and teardown flushes

`DataPageStore` (`src/views/DataPageView/storage/DataPageStore.types.ts`) abstracts storage behind `load()` and `save(document, revision) -> SaveDataPageResult` (`saved` | `stale` | `failed`). `DevDataPageView` instantiates `createBrowserDataPageStore` keyed by `avandar:dev-data-page:${workspaceId}`:

- **`load()`** reads `{ revision, document }` from `localStorage`, passes `stored.document` through `DataPageDocument.fromJson(stored.document, { isGadgetReadable })` (locking unknown gadget<sup>G6</sup> kinds), and defaults to `{ status: "ready", document: DataPageDocument.makeEmpty(), revision: 0 }` when the key is absent.
- **`save()`** runs `_saveSync` synchronously before returning its resolved promise: it guards against `revision >= Number.MAX_SAFE_INTEGER`, serializes `{ revision: revision + 1, document: DataPageDocument.toJson(document) }`, re-reads `localStorage` to verify `(_read(key)?.revision ?? 0) === revision` (returning `{ status: "stale" }` if another tab saved a newer revision<sup>G11</sup>), and writes via `localStorage.setItem`. Performing the read-check-write synchronously inside the `async` function ensures `pagehide` and React unmount flushes complete before the browser unloads the tab.

`createDataPageSaver` (`src/views/DataPageView/storage/useDataPageSaving/createDataPageSaver/createDataPageSaver.ts`) manages debounced, serialized persistence:

```mermaid
---
config:
  layout: elk
---
stateDiagram-v2
  [*] --> Saved : initialized with<br/>loaded revision
  Saved --> Saving : markChanged() sets hasChanges<br/>and 1000 ms timer
  Saving --> Saved : save succeeds and<br/>no new edits arrived
  Saving --> Saving : save succeeds while<br/>new edits arrived<br/>(revision incremented)
  Saving --> Unsaved : getStorageProblems<br/>non-empty or store.save fails<br/>(retries every 5000 ms)
  Unsaved --> Saving : retry timer (5000 ms),<br/>debounce timer after<br/>markChanged() (1000 ms),<br/>or saveNow()
  Saving --> Stale : store.save returns stale<br/>(terminal#59; future<br/>edits ignored)
```

> *At most one save runs at a time (`state.running`); `saveNow()` awaits any in-flight save before checking whether newer edits still need flushing.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **hasChanges** | Flag recording that edits arrived since the last save started and require another flush. |
> | **getStorageProblems** | `DataPageDocument` validator run before `store.save` so invalid documents fail fast instead of corrupting storage. |
> | **Stale** | Terminal saver state entered when another browser tab already saved a newer revision<sup>G11</sup>. |

Before calling `store.save`, `_trySave` runs `DataPageDocument.getStorageProblems(document)` so an un-storable document fails fast with a `Logger.error` diagnostic instead of corrupting storage. `useDataPageSaving` (`src/views/DataPageView/storage/useDataPageSaving/useDataPageSaving.ts`) wires Tiptap `update` events (skipping `AddLine.isTemporaryTransaction`), `document` `visibilitychange` (`hidden`), `window` `pagehide`, and React effect cleanup unmount to `saver`, reading the clean document via `AddLine.getCleanDoc(editor.view)`. When `isReadOnly` is `true` (a page saved by a newer version of the app that this client can still display read-only, `status === "newer"`), no save listeners are attached so saving cannot discard fields this version does not understand.

### 9.2 The development-only route gates the editor out of production and mounts the `DataPageView` shell

- **Route gating (`src/routes/_auth/$workspaceSlug/page-editor-dev.tsx`):** `beforeLoad` throws `notFound()` when `!import.meta.env.DEV`, and `DevDataPageView` is lazily imported only inside `import.meta.env.DEV`, keeping the development editor out of production bundles and unreachable in non-development builds.
- **Load states and session wiring (`DataPageView.tsx`, `useLoadedDataPage.ts`, `DataPageEditor.tsx`):** Loads once per mount (keyed by `workspace.id`). Renders `DataPageSkeleton` while loading, `DataPageMessage` on `failed` (with **Try again**), `invalid`, or `newer` with `document === undefined` (with **Reload**), and mounts `DataPageEditor` with `isReadOnly={result.status === "newer"}` (showing `PageNotice`) when a document is available. `DataPageEditor` calls `useDataPageEditor` and `useDataPageSaving`, provides `{ editor, widgetHosts, saving, isReadOnly }` through `DataPageEditorSessionContext`, and renders `AppSlate` with `PageBar` (`SaveStatus`, `UndoRedoButtons`), `PageNotice`, and `PageSheet`.
- **Title, page-wide undo, and focus (`PageTitle.tsx`, `PageSheet.tsx`, `createTitleKeys.ts`, `focusDataPage.ts`):** `PageTitle` auto-focuses on a fresh empty page, strips pasted line breaks into spaces, writes `header.title` via `setDataPageAttribute(..., { burst: "title" })`, and moves focus synchronously to the body start via `focusDataPage(editor, "start")` on `Enter` or `ArrowDown` at end (skipping IME composition). `createTitleKeys` returns focus to `[data-page-title]` on `ArrowUp` from the first line. `PageSheet`'s `_onUndoKeys` intercepts `Mod+Z`, `Mod+Shift+Z`, and `Mod+Y` outside independent `input`/`textarea`/nested `contenteditable` fields so Undo/Redo works from the title or right after interacting with a gadget<sup>G6</sup>.
- **Margin handles and empty-page starters (`BlockHandles.tsx`, `useBlockHandles.ts`, `BlankPageChoices.tsx`):** `useBlockHandles` aligns the `+` (**Add below**) and grip (**Select**) handles to the first line height of the mouse-hovered block (or the selected top-level block when focused), clearing hover on edits so handles stay out of the way while typing. Clicking the empty space below the body (`PageBody`'s `pageBodyEnd`) appends a blank paragraph if needed and focuses the end synchronously. `BlankPageChoices` shows **Start with** buttons (**Large heading**, **Bulleted list**) whenever the document is a single empty paragraph.
- **Floating text toolbar (`TextToolbar/`):** `useTextSelection` waits until pointer drag or Shift+Arrow selection finishes (`useIsSelecting`) and hides during IME composition (`editor.view.composing`), returning either `{ type: "words", from, to }` (including eligible `AllSelection` ranges via `getAllSelectionTextRange`, which excludes documents with gadgets<sup>G6</sup> or locked blocks<sup> G8</sup>) or `{ type: "link", from, to, href }` when the caret sits inside a link. `useTextToolbar` switches `TextToolbarContent` among `FormatButtons` (Bold, Italic, Underline, Link, `TextKindMenu`, Bulleted list, Numbered list), `LinkCard` (**Open**, **Change**, **Remove**), and `LinkField` (validating via `getSafeLinkHrefFromInput` with error `"Use a web address or an email address"`). `useTextToolbarKeys` captures `Alt+F10` (enter toolbar), `Mod+K` (open link field), and `Escape` (close toolbar) on the editor DOM in capture phase, while `KeptSelection` applies `[data-kept-selection]` decorations so the selected words stay visibly highlighted while focus is inside `LinkField`.
- **Intentional layout seams:** `PageCover`, `PageLogo`, `PageByline`, `PageFilterBar`, `BlockMenu`, and `PageOverlays` are mounted in `PageHeader`, `PageSheet`, and `PageBody` returning `null`, reserving DOM positions for subsequent milestones.

### 9.3 Opt-in Firefox and WebKit Playwright projects verify data-page specs without slowing default Chromium runs

Independently of the runtime editor code, `playwright.config.ts` and `scripts/test-runners/run-e2e.ts` add optional `firefox` and `webkit` Playwright projects matching `ALL_BROWSERS_SPEC_PATTERN` (`/data-page-[\w-]+\.spec\.ts$/`). When `run-e2e.ts` sees `--project=firefox` or `--project=webkit` (or `PLAYWRIGHT_E2E_ALL_BROWSERS=1` is set), those projects are enabled; default Chromium runs remain unchanged. `tests/e2e/helpers/auth.ts` extracts `submitSignInForm`, and `tests/e2e/helpers/openDevDataPage.ts` seeds `avandar:dev-data-page:${workspaceId}` in `localStorage` before signing in and exposes a `read()` helper that dispatches `pagehide` before reading back the saved document.

## 10. Interface changes

Live screenshots are blocked because no development server is running in this environment and starting the local Supabase-dependent stack is prohibited. The ASCII wireframes below document the development page editor layout, its named surfaces, and its floating controls.

```text
+------------------------------------------------------------------------------+
| Page                          [ Saved in this browser ]  [ Undo ]  [ Redo ]  |  <- A: AppSlate + PageBar
+------------------------------------------------------------------------------+
|  +------------------------------------------------------------------------+  |
|  | (!) This page was made with a newer version of Avandar. Reload to      |  |  <- B: PageNotice
|  |     edit it.                                              [ Reload ]   |  |     (read-only "newer")
|  +------------------------------------------------------------------------+  |
|                                                                              |
|        Page title                                                            |  <- C: PageTitle (autosize)
|                                                                              |
|  [+] [::]  Write, or press / to add something                                |  <- D: BlockHandles + PageBody
|                                                                              |
|            +--------------------------------------------------------------+  |
|            | Sample <id>. Drawn 1 times.                                  |  |  <- E: GadgetFrame inside
|            | [ Pressed 0 times ]                                          |  |     createGadgetNodeView
|            +--------------------------------------------------------------+  |
|                                                                              |
|            +--------------------------------------------------------------+  |
|            | [lock] This part can't be changed here. It's kept as it is.  |  |  <- F: LockedBlockView
|            +--------------------------------------------------------------+  |
|                                                                              |
|            [ H1 Large heading ]  [ * Bulleted list ]                         |  <- G: BlankPageChoices
|                                                                              |     (empty page only)
+------------------------------------------------------------------------------+

App toolbar excerpt when another tab saved a newer revision (SaveStatus stale state, schematic: exact word breaks vary by width and language):
+------------------------------------------------------------------------------+
| Page  [ Not saved. This page was changed somewhere ... ]   [ Undo ] [ Redo ] |
+------------------------------------------------------------------------------+
Full status text: "Not saved. This page was changed somewhere else. Copy anything you want to keep, then reload. Reloading loses your unsaved changes." The status wraps inside its max width of 380 beside Undo and Redo on one toolbar row at the checked window size, so the toolbar is taller in stale only and its height varies by language. The full toolbar row also holds the sidebar toggle, the Page title, the offline indicator, Send feedback when enabled, and Chat when available.
Checked at 1440x720. At about 800px or less with chat open and Send feedback enabled, Chat can leave the toolbar in French and Swahili even when the page is saved: French measures 22 of 48px of Chat inside at 800px and 0 of 48px at 768px, against 44 of 44px and 34 of 42px before the one-row fix. Send feedback is off by default, and with it off Chat stays inside at those widths. Revisit narrow toolbar wrapping before this editor opens to users off its development-only route.

Wireframe key:
  A  PageBar inside AppSlate toolbarButtonSection: SaveStatus + UndoRedoButtons
     (SaveStatus hides when isReadOnly is true; shows "Saving...", "Saved in
     this browser", "Not saved. Trying again", or the stale conflict message).
  B  PageNotice: info alert shown above PageSheet when result.status === "newer"
     (read-only).
  C  PageTitle: single-line autosize textarea stored in doc.attrs.header.title.
  D  BlockHandles: margin "+" (Add below) and "::" (Select) aligned to line 1.
  E  Gadget block: bordered slot hosting a portal from WidgetHostRegistry.
  F  LockedBlockView: read-only card for unsupported, unknown, image, or canvas blocks.
  G  BlankPageChoices: "Start with" group shown only on a single blank paragraph.
```

```text
DataPageMessage (full-page error, invalid-document, or unreadable-newer state):
+------------------------------------------------------------------------------+
| Page                                                                         |  <- AppSlate (no PageBar)
+------------------------------------------------------------------------------+
|                                                                              |
|   +----------------------------------------------------------------------+   |
|   | (!) failed:  This page couldn't be loaded.           [ Try again ]   |   |  <- DataPageProblem
|   |     invalid: This page can't be opened because its saved copy can't  |   |     (one alert rendered
|   |              be read. Nothing in it was changed. Email               |   |      per load failure
|   |              support@avandarlabs.com for help with it.               |   |      reason)
|   |     newer:   This page was made with a newer version of Avandar.     |   |
|   |              Reload to edit it.                      [ Reload ]      |   |
|   +----------------------------------------------------------------------+   |
|                                                                              |
+------------------------------------------------------------------------------+

Wireframe key:
  DataPageMessage replaces DataPageEditor inside AppSlate when loading fails
  (reason="failed", retryable via Try again), stored JSON fails validation
  (reason="invalid", no action button), or a newer-version page cannot be
  rendered read-only (reason="newer", document === undefined, Reload button).
```

```text
TextToolbar (selection of words):
+--------------------------------------------------------------------+
| [B] [I] [U] [Link] | [ Text v ] | [* List] [1. List]               |
+--------------------------------------------------------------------+
                         | Text           |
                         | Large heading  |  (3 offered heading sizes;
                         | Medium heading |   level 4 displays as
                         | Small heading  |   "Smallest heading")
                         | Quote          |

TextToolbar (LinkCard, caret inside link):
+--------------------------------------------------------------------+
| https://example.org/report  [ Open ]  [ Change ]  [ Remove ]       |
+--------------------------------------------------------------------+

TextToolbar (LinkField, via Link button or Mod+K):
+--------------------------------------------------------------------+
| [ Paste or type a link         ]  [ Done ]  [ Remove link ]        |
| (error: "Use a web address or an email address")                   |
+--------------------------------------------------------------------+

SlashMenu (typed "/" or "+" Add below handle):
+-----------------------------------+
| TEXT                              |
|  T   Text                         |
|  H1  Large heading             #  |
|  H2  Medium heading           ##  |
|  H3  Small heading           ###  |
|  *   Bulleted list             -  |
|  1.  Numbered list            1.  |
|  "   Quote                     >  |
|  </> Code                    ```  |
|  --- Divider                 ---  |
+-----------------------------------+
(While filtering, group headers hide and matches sort by match rank;
 an unmatched query shows: Nothing called "<query>".)
```

## 11. Decisions

Product decisions already made during planning and building are recorded verbatim in **Decisions made for you** above. The architectural choices below govern how this branch implements the editor in code.

- **Isolate Tiptap behind `DataPageEditorAdapter` and wrap unsupported blocks in read-only, indivisible `lockedBlock` nodes.** The alternative was letting React components manipulate ProseMirror nodes directly or dropping/coercing unrecognized block types on load. Isolating conversion lets future storage or editor changes touch one module and guarantees forward compatibility with `image`, `canvas`, `row`, `container`, and future schema blocks. Reverse this only if a future block requires live collaborative CRDT sync at a finer granularity than `DataPageDocument`.
- **Store `header`, `style`, `filters`, and `fieldLinks` on the root ProseMirror `doc` node and group rapid title/gadget<sup>G6</sup> edits with `joinUndoBurst`.** The alternative was keeping the title and metadata in separate React state with independent undo. Keeping them on `doc.attrs` puts title, body, and gadget updates into a single chronological undo stack, while ProseMirror's `"composition"` metadata collapses rapid typing bursts within 800 ms into one undo step. Reverse this if a ProseMirror upgrade changes how `prosemirror-history` treats synthetic `"composition"` IDs.
- **Host live gadget<sup>G6</sup> React trees in an off-DOM `WidgetHostRegistry` rendered via React portals, keeping up to 5 recently deleted gadgets mounted off-screen for undo.** The alternative was rendering gadgets inside ProseMirror via `ReactNodeViewRenderer`. ProseMirror destroys and recreates node views when blocks move or are deleted and undone, which would reset stateful charts, maps, and scroll offsets; external DOM hosts and microtask scroll restoration keep widget instances intact across moves and undo. Reverse this only if gadgets become purely stateless views.
- **Keep `+` handle slash searches out of undo history and storage via `AddLine`, promoting lasting text into a single undo step only if the user keeps typing.** The alternative was inserting ordinary `"/"` text when clicking `+`. Ordinary text would overwrite pending redo stacks on cancel and persist stray slashes if the user closed the tab mid-search. Revisit or redesign this mechanism if the edge-case undo limitations listed in Section 12 prove too fragile to patch incrementally.
- **Protect selected gadgets<sup>G6</sup> and locked blocks<sup> G8</sup> with `draggable: false`, `copy`-instead-of-`cut`, `paste`-below, and brief `contentEditable="false"` to abort IME composition.** The alternative was relying on default ProseMirror `NodeSelection` behavior. Default behavior lets typing, pasting, or IME input overwrite a selected chart or map, and browser-native dragging conflicts with dragging inside embedded maps or tables. The copy-instead-of-cut rule (including its toast notification and its behavior on `lockedBlock` and `horizontalRule` selections) has not been confirmed by the owner and remains open in §13 Question 2; reverse the IME guard only if browser IME cancellation APIs become reliable.
- **Render blank-line prompts via `DataPagePlaceholder` (in `createDataPageExtensions.ts`) using a `TreeWalker` and `WeakSet` of textblock node views rather than Tiptap's stock placeholder extension.** The alternative was ProseMirror widget/node decorations from `@tiptap/extension-placeholder`. Walking only registered editable textblocks and skipping `contenteditable="false"` subtrees avoids mutating opaque gadget<sup>G6</sup> DOM while synchronizing per-block stored `hint` strings and focus-dependent prompts in one pass. Reverse this if a future ProseMirror/Tiptap placeholder extension handles custom per-block hints without traversing opaque node views.
- **Run `createBrowserDataPageStore.save` revision<sup>G11</sup> verification and `localStorage.setItem` synchronously before promise resolution.** The alternative was deferring writes across async ticks. Synchronous execution inside the `async` function ensures `visibilitychange`, `pagehide`, and unmount flushes persist reliably before tab teardown without changing the `Promise`-based `DataPageStore` contract needed by future server stores. No reversal is needed because server stores implement the same async interface.
- **Gate Firefox and WebKit Playwright projects behind `PLAYWRIGHT_E2E_ALL_BROWSERS=1`, auto-enabled by `run-e2e.ts` when `--project=firefox` or `--project=webkit` is passed.** The alternative was enabling all three browsers unconditionally on every `pnpm test:e2e` run, which would triple default CI and local E2E runtime for specs unrelated to the editor. Reverse this if the repository later promotes cross-browser execution to all E2E suites.

## 12. Deliberately not handled

### Scope boundaries and future seams

- **Alignment and quote attribution controls:** Stored `align: "center"`, `align: "end"`, and quote `cite` values are preserved on round-trip and rendered by `TextBlocks.module.css`, with no UI controls to set or change them.
- **Server persistence:** Storage beyond the workspace-scoped browser `localStorage` adapter (`createBrowserDataPageStore`) is out of scope; `DataPageStore` defines the interface for future backend stores.
- **Production routing:** `/<workspaceSlug>/page-editor-dev` throws `notFound()` outside `import.meta.env.DEV` and is not linked from navigation.
- **Unimplemented layout and block surfaces:** `PageCover`, `PageLogo`, `PageByline`, `PageFilterBar`, `BlockMenu`, and `PageOverlays` intentionally return `null`; `PictureBlock` and `CanvasArea` render `LockedBlockView`; and `GadgetViews` registers only the development-only `SampleGadgetView` (`canAdd: false`).

### Known behavioral limitations

The following edge-case defects in the temporary add line<sup> G1</sup> and list conversion logic are known and remain open in this branch:

- Redo during an active temporary add line<sup> G1</sup> search removes restored text from saving and history.
- Choosing a slash item after moving the caret left inside a query, or using a list shortcut on a temporary add line<sup> G1</sup>, leaves query text or a blank line behind.
- Closing a filtered search within the history grouping interval can undo the preceding edit along with it.
- A cross-block deletion across real text and a temporary add line<sup> G1</sup> makes an earlier undo do nothing.
- Wrapping a temporary add line<sup> G1</sup> search as a list leaves an extra blank paragraph after undoing.
- Moving from a temporary add line<sup> G1</sup> to an existing typed slash search either leaves the temporary slash behind (when queries match) or closes the destination menu (when queries differ).
- Undo throws a `RangeError` after some edits in a reused temporary add line<sup> G1</sup> when earlier edits existed in that blank line, or when deleting forward into an edited block.
- Composing text with two spaces in a temporary add line<sup> G1</sup> leaves raw letters on the page.
- Using the undo shortcut in the slash menu<sup> G12</sup> opened from the `+` handle after typing a query above the caret shifts the restored caret left by the query length.
- Opening and closing the slash menu<sup> G12</sup> from the `+` handle on a block above a hinted blank line breaks undo and redo of that line's hint<sup>G3</sup>.
- Converting a selection that starts inside a deeper nested child list changes only its unselected parent list.
- Converting a selection across multiple outer items (or Select All) in an already-matching outer list flattens nested lists and drops outer start number, alignment, and spacing.
- Converting a middle list between two numbered lists can join both sides and lose an explicit restart number on the following list.

### Not verified

- Native OS input methods (only simulated Chromium input-method composition was tested).
- Live Google Docs paste and direct Microsoft Word paste (only replayed captured HTML was tested).
- Direct system clipboard paste in a headed browser session.
- Spoken screen reader output (only WebKit's accessibility tree was inspected).

## 13. Open questions

These choices are not settled. Merging this change as it is chooses the option
marked "No action required".

1. **Should this branch keep text alignment and quote attribution read-only, schedule editing controls for a later milestone before existing dashboards migrate, or add those controls before merging?**
   - **Recommendation:** Keep text alignment and quote attribution read-only in this branch without adding editing UI here, and revisit whether to build controls before existing dashboards migrate to data pages<sup> G5</sup>. `DataPageEditorAdapter`, `createDataPageNodes.ts`, `QuoteBlock.ts`, and `TextBlocks.module.css` already preserve and render stored `align` (`"center"` and `"end"`) and quote `cite` attributes, so leaving editing UI out of this branch causes no data loss and requires no future storage format change while keeping this branch within its planned scope.
     - **No action required.** Merging this branch as it is preserves and renders stored `align` and quote `cite` values with no UI controls to set or change them.
   - **Alternative:** Keep this branch read-only for both fields, and commit now to adding alignment and quote-attribution editing controls in a later milestone before existing dashboards migrate so authors do not lose capabilities they currently use in dashboards.
     - **Required after merging:** The reviewer adds alignment and quote-attribution controls to a later milestone or files a follow-up ticket ahead of legacy dashboard migration.
   - **Alternative:** Add alignment and quote-attribution editing controls in this branch so the text editor can author every text-block field the stored format supports from the start.
     - **Required before merging:** The author adds alignment controls in `src/views/DataPageView/page/TextToolbar/FormatButtons.tsx` (updating `align` on alignable text and list blocks) and an editing control for `QuoteBlock`'s `cite` attribute in `src/views/DataPageView/document/QuoteBlock.ts` and the text toolbar or quote UI, with unit and E2E tests.

2. **When an author presses Cmd+X or Ctrl+X on a selected gadget<sup>G6</sup> or non-text block, should the editor keep copying gadgets in place with the toast notification (and narrow the rule for dividers and locked blocks<sup> G8</sup>), keep the current rule unchanged, copy silently, or cut gadgets like text?**
   - **Recommendation:** Keep copy-instead-of-cut with the toast `"Copied. It stays here until you delete it."` for gadgets<sup>G6</sup>, and narrow `_copyInsteadOfCut` so a selected `horizontalRule` divider cuts like text (matching range cuts) and a selected `lockedBlock` does not announce `"Copied. It stays here until you delete it."` for HTML that `LockedBlockNode` cannot paste back (`parseHTML: () => []`). Keeping gadgets in place on cut avoids losing a configured chart or map if the author forgets to paste, while the toast explains why the gadget stayed on screen; narrowing the check prevents a false copy toast on standalone locked blocks<sup> G8</sup> and removes the single-block vs range cut inconsistency on dividers.
     - **Required before merging:** The author narrows `_copyInsteadOfCut` in `src/views/DataPageView/editor/BlockGuards/BlockGuards.ts` to separate `gadget`, `lockedBlock`, and `horizontalRule` handling and updates `src/views/DataPageView/editor/BlockGuards/__tests__/BlockGuards.test.ts`.
   - **Alternative:** Keep `_copyInsteadOfCut` as implemented on this branch, applying copy-with-toast to every selected atom block<sup> G2</sup> (`gadget`, `lockedBlock`, or `horizontalRule`) and every range containing a kept block<sup> G7</sup>, accepting the un-pasteable `"Copied..."` toast on a standalone `lockedBlock` and the single-block vs range difference for dividers while the editor is development-only.
     - **No action required.** `_copyInsteadOfCut` in `src/views/DataPageView/editor/BlockGuards/BlockGuards.ts` already copies the selection without removing it and shows the toast.
   - **Alternative:** Keep copy-instead-of-cut without the toast notification to stay quieter and match the earlier spec before the message was added, accepting that `Cmd+X`/`Ctrl+X` gives no visible feedback that the block stayed behind.
     - **Required before merging:** The author removes the `notifySuccess` call from `_copyInsteadOfCut` in `src/views/DataPageView/editor/BlockGuards/BlockGuards.ts` and updates the toast assertion in `src/views/DataPageView/editor/BlockGuards/__tests__/BlockGuards.test.ts`.
   - **Alternative:** Let `Cmd+X`/`Ctrl+X` remove a selected gadget<sup>G6</sup> (and range selections containing a gadget) the same way as text, relying on Undo and `WidgetHostRegistry`'s 5-slot off-screen parking lot to recover accidental cuts without losing gadget state. This matches OS clipboard conventions and revises the unconfirmed product rule in **Decisions made for you**.
     - **Required before merging:** The author removes `_copyInsteadOfCut` (or restricts cut refusal to `lockedBlock`) in `src/views/DataPageView/editor/BlockGuards/BlockGuards.ts`, updates `src/views/DataPageView/editor/BlockGuards/__tests__/BlockGuards.test.ts` and `src/views/DataPageView/editor/BlockGuards/__tests__/BlockGuards.ranges.test.ts`, and updates the product rule for cutting gadgets<sup>G6</sup>.

3. **Should this development-only branch merge with the 13 known edge-case defects in `AddLine` and `toggleDataPageList` tracked as follow-up work, or should the undo `RangeError` and list-flattening defects be fixed before merging?**
   - **Recommendation:** Merge this development-only branch as it is and track the 13 defects listed in §12 as follow-up blockers before removing the development-only route gate, prioritizing the undo `RangeError` and redo text loss in `AddLine` and the multi-item nested-list flattening and restart-number loss in `toggleDataPageList`. Because `src/routes/_auth/$workspaceSlug/page-editor-dev.tsx` throws `notFound()` outside `import.meta.env.DEV` and stores pages only in browser `localStorage`, none of these defects can affect production users or server-stored pages today, while deferring them avoids stacking more ProseMirror history patches onto this branch.
     - **Required after merging:** The reviewer files follow-up tickets covering the 10 `AddLine` defects (`src/views/DataPageView/editor/SlashMenu/AddLine/AddLine.ts` and `src/views/DataPageView/editor/SlashMenu/addLineHistory.ts`) and 3 `toggleDataPageList` defects (`src/views/DataPageView/editor/toggleDataPageList/toggleDataPageList.ts`) as prerequisites before the editor leaves development.
   - **Alternative:** Fix the highest-severity defects before merging (`AddLine`'s undo `RangeError` in reused temporary add lines<sup> G1</sup> or forward deletion and redo text loss during an active search, plus `toggleDataPageList`'s multi-item outer-list flattening and restart-number loss) and defer the remaining caret, hint<sup>G3</sup>, and menu-transition edge cases to follow-up tickets. This keeps an unhandled runtime exception and destructive list flattening off the base branch while avoiding a full `AddLine` redesign in this pull request.
     - **Required before merging:** The author fixes those high-severity defects in `src/views/DataPageView/editor/SlashMenu/AddLine/AddLine.ts`, `src/views/DataPageView/editor/SlashMenu/addLineHistory.ts`, and `src/views/DataPageView/editor/toggleDataPageList/toggleDataPageList.ts`, and adds regression tests in `src/views/DataPageView/editor/SlashMenu/__tests__/addLineHistory.integration.test.tsx` and `src/views/DataPageView/editor/toggleDataPageList/toggleDataPageList.test.ts`.
     - **Required after merging:** The reviewer files follow-up tickets for the remaining lower-severity `AddLine` and `toggleDataPageList` edge cases listed in §12.
   - **Alternative:** Merge this branch as it is without filing separate follow-up tickets now, leaving the 13 edge cases in §12 to be addressed only if they surface during downstream editor work or if `AddLine` is replaced with ordinary text insertion. This avoids tracking overhead while the route is development-only, at the risk of carrying the undo `RangeError` and list flattening forward if the route gate is later removed without revisiting §12.
     - **No action required.** Merging this branch as it is lands the current `AddLine` and `toggleDataPageList` implementations behind the `import.meta.env.DEV` gate in `src/routes/_auth/$workspaceSlug/page-editor-dev.tsx`.

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Confirm `ava supabase status` reports this worktree's own project, running `ava supabase switch` first if it does not, and reset the database if needed for a clean local login.

   ```sh
   ava supabase status
   ```

2. Start the development server, open the printed URL, and sign in with the seeded user defined in `seed/SeedData.ts`.

   ```sh
   pnpm dev
   ```

3. Open `/avandar-labs/page-editor-dev`. Confirm the empty page focuses the **Page title** field, shows the blank-line prompt **Write, or press / to add something**, and displays the **Start with** buttons (**Large heading** and **Bulleted list**) below the editor.

4. Type the title below and press Enter. Confirm focus moves immediately to the first body paragraph so the next typed character lands in the body rather than the title.

   > Quarterly summary

5. Type `/` on a blank line, narrow the menu with `quote`, and press Enter to insert a quote block. Hover the block in the left margin, click **Add below** (`+`), type a few letters without choosing an item, then press Cmd+Z or Ctrl+Z and confirm the temporary search line disappears without creating an undo entry or erasing a pending redo (pressing Escape after typing letters instead promotes that `/...` text as a single undoable edit; pressing Escape before typing removes the untouched line without history).

6. Type a sentence in a paragraph, select a word, and confirm the **Text formatting** floating toolbar opens above the selection. Toggle **Bold**, open the text kind dropdown (offering **Text**, **Large heading**, **Medium heading**, **Small heading**, and **Quote**), press Cmd+K or Ctrl+K, enter an unsupported address such as `tel:5551234` and click **Done** (or press Enter) to verify the error **Use a web address or an email address**, then enter the address below and click **Done**.

   > example.org/report

7. Confirm the top bar transitions from **Saving...** to **Saved in this browser** after about one second, then reload the page and verify the title, formatted text, quote, and link persist with `https://example.org/report`.

8. Open a second browser tab to `/avandar-labs/page-editor-dev`, make an edit in the second tab and wait for **Saved in this browser**, then edit the first tab and wait for its save attempt. Confirm the first tab refuses to overwrite the newer revision<sup>G11</sup> and displays **Not saved. This page was changed somewhere else. Copy anything you want to keep, then reload. Reloading loses your unsaved changes.**

9. To exercise live gadget<sup>G6</sup> hosting, locked blocks<sup> G8</sup>, keyboard navigation, paste sanitization, and add-line undo history without manually crafting `localStorage` payloads, run the focused unit/integration suites and each data-page Playwright spec one at a time.

   ```sh
   pnpm vitest run src/views/DataPageView
   ```

   ```sh
   pnpm test:e2e tests/e2e/data-page-writing.spec.ts
   ```

   ```sh
   pnpm test:e2e tests/e2e/data-page-keyboard.spec.ts
   ```

   ```sh
   pnpm test:e2e tests/e2e/data-page-gadget-blocks.spec.ts
   ```

   ```sh
   pnpm test:e2e tests/e2e/data-page-toolbar.spec.ts
   ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Add line (temporary add line) | A temporary paragraph containing `/` that opens when an author clicks the `+` (**Add below**) handle beside a block. While the author filters the slash menu<sup> G12</sup>, edits to it stay out of undo history and browser storage until an item is chosen or the text is promoted. |
| **G2** Atom block | A non-text block that ProseMirror treats as a single indivisible unit rather than editable text: a gadget<sup>G6</sup>, a locked block<sup> G8</sup>, or a divider. |
| **G3** Blank-line hint (hint) | An optional prompt string stored on an empty paragraph, heading, quote, or list item, such as from a template. It appears in the editor while the block is blank, is never shown to readers, and is cleared once the author types in that block. |
| **G4** Block handle | The `+` (**Add below**) and grip (**Select**) controls shown in the left margin beside the hovered or selected top-level block. |
| **G5** Data page | A workspace document combining formatted text, lists, quotes, and live data gadgets<sup>G6</sup>, stored in the versioned `DataPageDocument` JSON format. |
| **G6** Gadget | A live data widget placed as a block on a data page<sup> G5</sup>, such as a chart, map, or data table, whose interactive state lives inside a React component rather than editable prose. |
| **G7** Kept block | A gadget<sup>G6</sup> or locked block<sup> G8</sup> that selection guards protect from being overwritten, deleted, or cut as part of a multi-block range selection, unlike plain text blocks or dividers. |
| **G8** Locked block | A read-only placeholder card (`lockedBlock`) wrapping any stored block this editor cannot edit yet, such as an image, row, canvas, or unrecognized gadget<sup>G6</sup> kind, so its original JSON saves back unchanged. |
| **G9** Promotion (promote) | Turning a temporary add line<sup> G1</sup> into an ordinary paragraph recorded as a single undo step when the author types lasting text or leaves the line with non-empty text instead of choosing a menu item. |
| **G10** Readable gadget | A gadget<sup>G6</sup> whose `kind` has a registered renderer in this version of the app (`isGadgetReadable`), as opposed to an unrecognized gadget kind loaded as a locked block<sup> G8</sup>. |
| **G11** Revision | An integer counter stored alongside a data page<sup> G5</sup> in browser storage and incremented on each save so a tab holding an older revision detects a conflict (`stale`) instead of overwriting edits from another tab. |
| **G12** Slash menu | The searchable popup list of insertable block types opened by typing `/` in text or clicking a block's `+` (**Add below**) handle. |
| **G13** Undo burst | A sequence of rapid edits to a page-level or gadget<sup>G6</sup> field such as the title within 800 ms that `joinUndoBurst` collapses into a single ProseMirror undo step. |

</small>
