# DataPageDocument stored page format

<small>Prepared December 26, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>18</td><td>Insertions (+)</td><td>4,536</td></tr>
> <tr><td>Added</td><td>18</td><td>Deletions (-)</td><td>0</td></tr>
> <tr><td>Deleted</td><td>0</td><td>Net change</td><td>+4,536</td></tr>
> </table>

</small>

## Decisions made for you

Made during planning and building so that work could continue. The owner has not
confirmed them.

### PX26. Opening a page made by a newer version of the app (2026-12-26)

**Question.** A page saved by a newer version of the app "opens to read only".
What does someone see?

**Chosen.** Everything this version can read, with a locked note in place of
blocks it does not know, and an offer to reload. If the title, style or list of
blocks cannot be read, only the message. Such a page is never saved or published
from here.

**Why.** Someone who needs a number now can read it. Nothing can be damaged,
because nothing is written.

| Also considered | Why not |
| --- | --- |
| Always only the message | Hides a page that is mostly readable |

**Recommendation followed:** yes.

**Affects.** Reading a page returns the readable part as a best effort, marked
as not for saving.

**To change it.** Show only the message. Stored pages are not affected.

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

## 1. Purpose

Data Pages<sup> G5</sup> need a stored document format that does not depend on any single editor, browser, or gadget<sup>G7</sup> renderer. Without a shared, versioned format, every surface that edits, saves, publishes, filters, or searches a page would have to interpret raw JSON on its own, and opening a page saved by a newer app build would either fail outright or silently drop blocks the older build does not recognize.

This change:

- Defines the version 1 stored page format, separating top-level layout blocks (rows and canvas<sup>G2</sup> areas) from blocks that may sit inside columns or canvas items (§4).
- Reads stored page JSON while preserving unrecognized, malformed, or misplaced blocks verbatim as opaque blocks, and returns read-only previews for pages saved by newer versions (§5).
- Adds shared helpers to traverse and transform page blocks, remove blocks while repairing multi-column rows, and catch broken blocks before saving (§6).
- Adds deterministic full and seeded-random page fixtures for round-trip and downstream tests (§7).
- Also ships, unrelated: later cross-milestone product decisions in the Data Pages<sup> G5</sup> spec (§8).

## 2. Background technical context

```text
shared/
├── lib/
│   └── uuid.ts
└── models/
    ├── DataPage/
    │   └── DataPageDocument/ (new)
    └── RichTextDocument/
```

<small>

| Unit | What it is |
| --- | --- |
| `uuid.ts` | Generates random UUIDs by wrapping the `uuid` npm package. `DataPageDocument` calls it when `makeEmpty` or tree repair synthesizes a blank paragraph or a fallback row column. |
| `DataPageDocument` | The versioned stored document model for Data Pages<sup> G5</sup>, shared by the web app and Supabase Deno edge functions. No editor, view, or database table imports it yet; it depends on `RichTextDocument` for link checks and `uuid.ts` for generated IDs. |
| `RichTextDocument` | The existing stored rich-text document model used for case comments. `DataPageDocument` imports its `isSafeLinkHref` helper to enforce the same allowed link schemes (`http:`, `https:`, `mailto:`). |

</small>

## 3. Shape of the solution

This section maps the new `DataPageDocument` modules and shows how the five strands of this change connect. All new production code lives in `shared/models/DataPage/DataPageDocument/`, which has no React or browser-only dependencies so both the web app and Deno edge functions can import it.

```mermaid
flowchart TD
  Facade["DataPageDocument.ts<br/>Public facade, v1 and newer schemas,<br/>fromJson, toJson, getStorageProblems"]
  BlockSchema["DataPageBlockSchema.ts<br/>Place-aware block reader, depth caps,<br/>getStoredBlockProblems"]
  Tree["DataPageTree.ts<br/>Walkers, mapBlocks, filterBlocks,<br/>row repair,<br/>pre-save tree diff"]
  Json["DataPageJson.ts<br/>Iterative JSON check, proto guards,<br/>newer metadata extraction, ID helpers"]
  Fields["DataPageFieldSchemas.ts<br/>Plain-object check, undefined stripping,<br/>inline text runs, lists, filters, header, style"]
  Base["DataPageDocument.types.ts &amp;<br/>DataPageDocument.constants.ts<br/>Types and literal tuples"]
  RichText["RichTextDocument.ts (existing)<br/>isSafeLinkHref link allowlist"]
  Uuid["shared/lib/uuid.ts (existing)<br/>uuid() for blank paragraphs and columns"]

  Facade -->|"reads blocks via<br/>PageBlockSchema"| BlockSchema
  Facade -->|"delegates traversal<br/>and repair"| Tree
  Facade -->|"checks JSON,<br/>__proto__ keys,<br/>newer-page metadata"| Json
  Facade -->|"builds header, style,<br/>filter schemas"| Fields
  Tree -->|"checks page-only blocks<br/>and problems"| BlockSchema
  Tree -->|"serializes blocks for<br/>problem checks"| Json
  Tree -->|"generates fallback IDs"| Uuid
  BlockSchema -->|"validates text, lists,<br/>filters, pictures"| Fields
  BlockSchema -->|"checks block<br/>__proto__ keys"| Json
  Json -->|"checks plain objects<br/>and newer filters"| Fields
  Fields -->|"validates link<br/>href schemes"| RichText
  Fields -->|"shares constants<br/>and types"| Base
```

> *`DataPageDocument.ts` is the only entry point callers import; internal modules separate schema validation, JSON boundary guards, and tree operations.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **v1** | Version 1 of the stored `DataPageDocument` format. |
> | **proto guards** | Checks for own `__proto__` keys parsed from JSON. |
> | **PageBlockSchema** | Place-aware Zod reader that turns invalid or misplaced blocks into `unknown`. |
> | **getStoredBlockProblems** | Helper that explains why a single stored block fails schema validation. |
> | **isSafeLinkHref** | Existing link validator allowing only `http:`, `https:`, and `mailto:`. |

Strands §4 through §6 build on each other in dependency order: §4 defines the stored shape and placement grammar, §5 explains how `fromJson` parses stored JSON into that shape while isolating bad or newer blocks, and §6 explains how callers traverse, transform, filter, and pre-validate a document. Strand §7 adds deterministic fixtures built on top of §4 and §6. Strand §8 covers two documentation files that shipped on the same branch and are independent of the `DataPageDocument` code.

## 4. DataPageDocument stores a versioned page with separate rules for top-level blocks and blocks inside columns or canvas items

This strand defines what a valid version 1 Data Page<sup> G5</sup> looks like in storage and answers how the type system and schemas prevent nested multi-column layouts and duplicate encodings.

### 4.1 Blocks inside row columns or canvas items follow narrower placement rules than top-level page blocks

A stored page (`DataPageDocument.T`) holds `{ version: 1, header, style, filters, fieldLinks, blocks }`, where `filters` are page-level filter controls and `fieldLinks` declare which dataset columns or case fields represent the same value under different names. Its block tree splits into two placement levels: **page-level blocks<sup> G11</sup>** (`DataPageBlock`) and **cell-level blocks<sup> G3</sup>** (`DataPageCellBlock`). Rows and canvas<sup>G2</sup> areas may appear on the page itself or inside a container<sup>G4</sup> on the page, and never inside a row column, a canvas item, or a container inside either of those.

```mermaid
%%{init: {'flowchart': {'nodeSpacing': 70, 'rankSpacing': 90, 'wrappingWidth': 300}}}%%
flowchart TD
  Doc["DataPageDocument.T<br/>version: 1, header, style,<br/>filters, fieldLinks"]
  Row["DataPageRowBlock<br/>(page-level only)<br/>2+ columns,<br/>widths sum to 1200 units"]
  PageContainer["DataPageContainerBlock<br/>(page-level)<br/>surface, optional title<br/>and maxWidth"]
  Canvas["DataPageCanvasBlock<br/>(page-level only)<br/>pixel height, freely placed items<br/>(width out of 1200 units)"]
  CellContainer["DataPageCellContainerBlock<br/>(cell-level)<br/>surface, optional title<br/>and maxWidth"]
  Leaves["Leaf blocks and UnknownBlock<br/>paragraph, heading, quote,<br/>list, code, divider,<br/>image, gadget, unknown"]

  Doc -->|"blocks (min 1)"| Row
  Doc -->|"blocks (min 1)"| PageContainer
  Doc -->|"blocks (min 1)"| Canvas
  Doc -->|"blocks (min 1)"| Leaves
  PageContainer -->|"blocks (min 1,<br/>still page-level)"| Row
  PageContainer -->|"blocks (min 1,<br/>still page-level)"| PageContainer
  PageContainer --->|"blocks (min 1,<br/>still page-level)"| Canvas
  PageContainer -->|"blocks (min 1,<br/>still page-level)"| Leaves
  Row -->|"columns[].blocks<br/>(min 1, cell-level)"| CellContainer
  Row -->|"columns[].blocks<br/>(min 1, cell-level)"| Leaves
  Canvas -->|"items[].blocks<br/>(min 1, cell-level)"| CellContainer
  Canvas -->|"items[].blocks<br/>(min 1, cell-level)"| Leaves
  CellContainer -->|"blocks (min 1,<br/>stays cell-level)"| CellContainer
  CellContainer -->|"blocks (min 1,<br/>stays cell-level)"| Leaves
```

> *Entering a row column or a canvas<sup>G2</sup> item transitions permanently from page-level to cell<sup>G3</sup>-level placement; a container<sup>G4</sup> inside a cell stays cell-level, so rows and canvases can never nest inside columns or canvas items.*

`DataPageDocument.types.ts` defines `DataPageContainerBlock` and `DataPageCellContainerBlock` as two distinct TypeScript types rather than one generic `Container<TInside>` type because TypeScript rejects the circular generic alias when `DataPageBlock` references `Container<DataPageBlock>`. Both share `ContainerBase` (`id`, `spaceAbove?`, `type: "container"`, `title?`, `maxWidth?`, `surface`) and differ only in whether `blocks` holds `DataPageBlock[]` or `DataPageCellBlock[]`.

The format deliberately does not know about gadget<sup>G7</sup>-specific settings schemas, editor selection state, or page type metadata. `DataPageGadgetBlock.settings` is typed as `Json` so each gadget renderer owns its own schema, and `DataPageUnknownBlock` (`{ type: "unknown", raw: Json }`) acts as an opaque wrapper whose `raw` value `DataPageDocument.toJson` writes back verbatim.

### 4.2 Canonical storage rules eliminate alternate encodings of the same page

Because round-trip fidelity requires one stored representation per logical page state, `DataPageDocument.ts`, `DataPageFieldSchemas.ts`, and `DataPageBlockSchema.ts` reject empty structural arrays and fractional layout coordinates while keeping empty strings meaningful.

| Field or structure | Rule enforced by schema | Reason |
| --- | --- | --- |
| `document.blocks`, `container.blocks`, `column.blocks`, `canvasItem.blocks`, `list.items` | Non-empty (`min(1)`); `DataPageDocument.makeEmpty()` stores one blank paragraph | Gives an empty page one stable stored shape and avoids empty structural shells |
| `header` optional fields (`subtitle`, `author`, `date`, `cover`, `logo`) | Absent means turned off; `""` or `{ picture: null, alt: "" }` means turned on and unfilled | Distinguishes an enabled empty placeholder from a hidden header field |
| `text` inline runs<sup> G8</sup> and `marks` | `text` requires `min(1)`; `marks` is optional (`min(1)` when present) and each mark<sup>G10</sup> type appears at most once | Matches editor limits (no empty text runs or duplicate bold marks<sup>G10</sup>) and avoids `marks: []` vs omitted `marks` |
| `link` mark<sup>G10</sup> `attrs.href` | Must pass `isSafeLinkHref` from `RichTextDocument.ts` (`http:`, `https:`, `mailto:`) | Blocks script URLs such as `javascript:` using the same allowlist as case comments |
| `list.start` and `listItem.lists` | `start` is rejected when `ordered: false`; nested `lists` requires `min(1)` when present | Prevents meaningless numbering on bulleted lists and empty nested list arrays |
| Row column widths and canvas<sup>G2</sup> horizontal coordinates | Integer units in `DATA_PAGE_WIDTH_UNITS` (`1200`); row columns (`min(2)`) use positive integer widths summing to `1200`; canvas<sup>G2</sup> items satisfy non-negative integer `x >= 0`, positive integer `width` in `1..1200`, and `x + width <= 1200` | `1200` divides evenly by 2, 3, 4, 5, 6, 8, 10, and 12 without floating-point rounding drift |
| `gadget.settings` | Any JSON value other than `undefined` | Validated for JSON safety once at the page boundary; schema validation stays with each gadget<sup>G7</sup> |

## 5. Reading stored JSON isolates malformed blocks and returns read-only previews for newer versions

This strand builds on the version 1 schema in §4 and explains how `DataPageDocument.fromJson` turns arbitrary stored JSON into a typed `DataPageReadResult`.

**A reader expecting standard whole-document validation will misread `fromJson` in two ways.** First, an unrecognized block type, an unknown field on a block, a misplaced row inside a column, a text block with a `javascript:` link, or an unreadable gadget<sup>G7</sup> does **not** make `fromJson` return `status: "invalid"` and does **not** strip or mutate the block's contents: `fromJson` wraps that individual block as `{ type: "unknown", raw }` so sibling blocks remain readable and saving writes `raw` back untouched. Only non-object inputs, errors or unknown keys on the top-level page envelope (`version`, `header`, `style`, `filters`, `fieldLinks`, or a missing, non-array, or empty `blocks`), non-JSON values in `blocks`, own `__proto__` keys on the page root or those metadata fields, or duplicate IDs return `status: "invalid"`. Second, a numeric `version` greater than `1` never returns `invalid`: it enters a read-only best-effort preview path (`status: "newer"`) that salvages readable metadata and blocks even when additive fields, invalid optional header fields, or colliding filter IDs are present.

```mermaid
stateDiagram-v2
  [*] --> RawJson: stored value enters fromJson()
  RawJson --> NewerPreview: numeric version > 1
  RawJson --> InvalidPage: non-JSON blocks, root __proto__,<br/>invalid v1 envelope, or duplicate ID
  RawJson --> ReadyPage: valid v1 page<br/>and unique IDs

  state ReadyPage {
    [*] --> KnownBlock: valid in place, within<br/>depth cap, readable gadget
    [*] --> LockedUnknown: unknown type,<br/>invalid field, cell-misplaced<br/>row/canvas, block __proto__,<br/>depth > cap, or unreadable gadget
    KnownBlock --> StoredJson: toJson() writes block fields
    LockedUnknown --> StoredJson: toJson() unwraps<br/>raw verbatim
  }

  state NewerPreview {
    [*] --> ReadOnlyDoc: required parts readable<br/>and structural IDs unique
    [*] --> NoPreview: blocks non-JSON, required part unreadable,<br/>or structural IDs repeated (document = undefined)
  }
```

> *Only `ready` pages may be edited and saved; `newer` pages return a read-only best-effort `document` (or `undefined`) and lock<sup>G9</sup> unknown or unreadable blocks the same way as `ready` pages.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **RawJson** | Unparsed stored input passed to `DataPageDocument.fromJson`. |
> | **ReadyPage** | Editable `status: "ready"` result for a valid version 1 page. |
> | **NewerPreview** | Read-only `status: "newer"` result for a numeric `version > 1` page. |
> | **InvalidPage** | Failed `status: "invalid"` result carrying `problems[]`. |
> | **KnownBlock** | Typed block that parsed cleanly and passed `isGadgetReadable`. |
> | **LockedUnknown** | Block wrapped as `{ type: "unknown", raw }` to keep it uneditable and lossless. |
> | **StoredJson** | Serialized JSON emitted by `DataPageDocument.toJson`. |
> | **ReadOnlyDoc** | Best-effort `document` returned on a `newer` preview. |
> | **NoPreview** | A `newer` result with `document: undefined` when required fields fail. |

### 5.1 `DataPageDocument.fromJson` checks version, JSON safety, and root keys before parsing blocks

**File: `shared/models/DataPage/DataPageDocument/DataPageDocument.ts`**

```typescript {6,11,17,20}
function _fromJson(
  json: unknown,
  options: Readonly<ReadOptions> = {},
): DataPageReadResult {
  ...
  if (typeof version === "number" && version > DATA_PAGE_VERSION) {
    return _readNewerJson({
      ...
    });
  }
  if (blocks !== undefined && !hasJsonBlocks) {
    return {
      status: "invalid",
      problems: ["blocks: must contain only JSON values"],
    };
  }
  if (DataPageJson.hasDisallowedRootProto(json)) {
    return { status: "invalid", problems: ["Unrecognized key: __proto__"] };
  }
  const result = DocumentSchema.safeParse(json);
  ...
}
```

The order of these checks matters because `PageBlockSchema` accepts arbitrary `unknown` values and wraps unrecognized ones in `{ type: "unknown", raw: value as Json }`. Without the boundary checks before `DocumentSchema.safeParse`, non-JSON values (`NaN`, `Infinity`, functions, cycles, sparse arrays) or own `__proto__` keys would slip inside `unknown.raw` or bypass strict object checks.

#### Step 1. Newer-version branch (`_readNewerJson`)

When `typeof version === "number" && version > 1`, `_fromJson` bypasses strict v1 validation and calls `_readNewerJson`. If `blocks` is absent or failed `DataPageJson.isJsonValue`, `_readNewerJson` returns `{ status: "newer", version, document: undefined }` immediately. Otherwise `DataPageJson.getNewerSourceFromJson` rewrites `version` to `1` for parsing, recovers readable header fields via per-field `.catch(undefined)` on optional properties (while keeping `header.title` required), and filters `filters` and `fieldLinks` through `_validEntries` with non-strict `NewerFilterSchema` and `NewerFieldLinkSchema` (dropping invalid or duplicate entries). `NewerDocumentSchema` then parses the page using `z.object` (stripping additive unknown keys on root, header, and style) and skips filter-ID uniqueness in `superRefine`. Finally, `_lockUnreadableGadgets` runs **before** `DataPageTree.dedupeNewerFilters`, so an unreadable gadget's<sup>G7</sup> `ownFilters` cannot displace a valid page filter (§5.2).

What breaks if this step runs later: any version > 1 page would fail `DocumentSchema`'s `version: z.literal(1)` check (and newer pages with non-JSON `blocks` or a root `__proto__` key would fail Steps 2 or 3), returning `status: "invalid"` instead of `status: "newer"`.

#### Step 2. Iterative JSON boundary check (`DataPageJson.isJsonValue`)

Before any Zod schema runs on `blocks`, `DataPageJson.isJsonValue` walks `blocks` with an explicit enter/exit stack. It rejects non-finite numbers (`NaN`, `Infinity`), functions, symbols, circular references (tracked via an `ancestors` set cleared on `exit`, so shared DAG references remain valid), sparse arrays or arrays with extra own properties such as `toJSON` (`_hasOnlyDenseIndexKeys`), and non-plain objects (checked via `isPlainObject`, which inspects the prototype chain rather than `Object.prototype` identity so objects parsed in another JS realm such as `node:vm` pass). Own object keys whose value is `undefined` are skipped because `JSON.stringify` omits them.

What breaks without it: `unknown.raw` and opaque `gadget.settings` could hold non-serializable values like `NaN`, cycles, or an array with a custom `toJSON` method, violating the `Json` contract and failing or mutating on `JSON.stringify`.

#### Step 3. Root and metadata prototype guard (`DataPageJson.hasDisallowedRootProto`)

For version 1 inputs, `DataPageJson.hasDisallowedRootProto` checks whether the page root or any value under `header`, `style`, `filters`, or `fieldLinks` carries an own `"__proto__"` property (as produced by `JSON.parse('{"__proto__":{}}')`). It deliberately skips `blocks`, which Step 5 checks per block.

What breaks without it: `z.strictObject` in Zod does not consistently reject own `"__proto__"` keys parsed from JSON, and checking `blocks` here would reject an entire page when a single malformed block or an opaque `gadget.settings` object contains `"__proto__"`.

#### Step 4. Undefined-key normalization and strict page parsing (`DocumentSchema`)

`DocumentSchema` wraps its object schemas with `withOmittedUndefinedKeys` (`z.preprocess(_omitUndefinedOwnKeys, schema)`), which copies plain objects without own `undefined` properties before `z.strictObject` runs. This lets in-memory TypeScript objects such as `{ type: "paragraph", id: "p1", content: [], hint: undefined }` or a `DataPagePicture` union with `{ url: "...", fileId: undefined }` validate identically to JSON-serialized objects, while still rejecting any defined unknown key. After validating the root, `DocumentSchema` runs `PageBlockSchema` on each entry in `blocks` (Step 5) and checks cross-page ID uniqueness in `superRefine` (§5.2).

#### Step 5. Place-aware recursive block parsing (`_readBlock`)

**File: `shared/models/DataPage/DataPageDocument/DataPageBlockSchema.ts`**

```typescript {7,11,16-17,25}
function _readBlock(options: {
  value: unknown;
  place: BlockPlace;
  depth: number;
}): DataPageBlock {
  ...
  if (depth > MAX_BLOCK_DEPTH) {
    return unknownBlock;
  }
  const blockType = _getBlockType(value);
  const schema = _getBlockSchema({ blockType, place });
  if (!schema) {
    return unknownBlock;
  }
  if (
    DataPageJson.hasBlockProto(value) ||
    (blockType === "list" && hasExcessiveListDepth(value))
  ) {
    return unknownBlock;
  }
  const parsed = schema.safeParse(value).data;
  if (!parsed) {
    return unknownBlock;
  }
  return _hydrateBlockChildren({ block: parsed, place, depth });
}
```

`PageBlockSchema` calls `_readBlock({ value, place: "page", depth: 0 })` for every top-level block. Rather than validating an entire subtree in one recursive Zod schema, `ContainerShellSchema`, `RowShellSchema`, and `CanvasShellSchema` leave child `blocks` arrays as `z.array(z.unknown()).min(1)`. Once the shell parses, `_hydrateBlockChildren` recurses into children at `depth + 1`, preserving `place: "page"` inside a page-level container<sup>G4</sup> and switching to `place: "cell"` inside row columns, canvas<sup>G2</sup> items, and cell<sup>G3</sup> containers. Because `_getBlockSchema` returns `undefined` for `"row"` and `"canvas"` when `place === "cell"`, a nested row or canvas locks<sup>G9</sup> only itself.

**Worked example.** Suppose a stored row `outer` has two columns of width `600`: column `a` contains a valid row `inner` (two columns of width `600` holding paragraphs `p2` and `p3`), and column `b` contains paragraph `p1`. `_readBlock` parses `outer` at `place: "page"`, validates `RowShellSchema` (2 columns summing to 1200, non-empty `blocks`), and calls `_hydrateCells` with `place: "cell"`. On `inner`, `_getBlockSchema({ blockType: "row", place: "cell" })` returns `undefined`, so column `a` receives `[{ type: "unknown", raw: inner }]` while `outer` and column `b` remain valid typed blocks.

#### Step 6. Unreadable gadget locking (`_lockUnreadableGadgets`)

When the caller supplies `options.isGadgetReadable` to report whether the current build can render a given gadget<sup>G7</sup>, `_lockUnreadableGadgets` maps over the parsed block tree and converts any `DataPageGadgetBlock` for which `isGadgetReadable(block)` returns `false` into `{ type: "unknown", raw: block as Json }`. This runs after `DocumentSchema` (or `NewerDocumentSchema`) succeeds so structural IDs<sup> G13</sup> and filter IDs on valid gadgets are already validated in version 1, and in newer previews it runs before `dedupeNewerFilters` so locked<sup>G9</sup> gadgets do not claim filter IDs.

### 5.2 Why version 1 enforces unique IDs across three namespaces while newer previews deduplicate colliding filters

`_getRepeatedDocumentIds` checks three separate ID namespaces:

1. **Structural block IDs:** every block's `id`, every row column's `id`, every canvas<sup>G2</sup> item's `id`, and the string `raw.id` (when present) of any `unknown` block, collected via `DataPageJson.getOwnBlockIds`. Keeping `unknown` block IDs in this set prevents a new block from colliding with an unseen block from a newer build.
2. **Filter IDs:** every page-level filter `id` combined with every gadget's<sup>G7</sup> block-only `ownFilters[].id` across the whole page. Checking both together prevents ambiguity when a gadget references a page filter by ID (for example in `pageFilters: { except }`, which lists page filters that gadget ignores).
3. **Field-link<sup>G6</sup> IDs:** every `fieldLinks[].id`.

In version 1, a repeat in any of the three namespaces fails `DocumentSchema` with `status: "invalid"` (and duplicate `ownFilters` IDs within one gadget<sup>G7</sup> lock<sup>G9</sup> that gadget in `GadgetBlockSchema`). In a version > 1 preview, repeated structural block IDs still omit the preview (`document: undefined`), because duplicate structural IDs<sup> G13</sup> break block addressing. Repeated page-level `filters` or `fieldLinks` IDs are dropped earlier by `_validEntries` in `getNewerSourceFromJson` (keeping the first valid entry), so `NewerDocumentSchema` never sees duplicate field-link<sup>G6</sup> IDs. Colliding filter IDs across gadgets and page filters are resolved rather than fatal: `NewerDocumentSchema` disables the filter-ID uniqueness check (`includeFilterIds: false`), and `DataPageTree.dedupeNewerFilters` resolves collisions after `_lockUnreadableGadgets` finishes (while a single gadget with duplicate `ownFilters` IDs still locks in `GadgetBlockSchema`).

**File: `shared/models/DataPage/DataPageDocument/DataPageTree.ts`**

```typescript {9-15,18-20}
function _dedupeNewerFilters(
  document: Readonly<DataPageDocumentT>,
): DataPageDocumentT {
  const seenFilterIds = new Set<string>();
  const blocks = _mapAllBlocks(document.blocks, (block) => {
    if (block.type !== "gadget" || !block.ownFilters) {
      return block;
    }
    const ownFilters = block.ownFilters.filter(({ id }) => {
      if (seenFilterIds.has(id)) {
        return false;
      }
      seenFilterIds.add(id);
      return true;
    });
    ...
  });
  const filters = document.filters.filter(({ id }) => {
    return !seenFilterIds.has(id);
  });
  return { ...document, filters, blocks };
}
```

**Worked example.** Consider a version 2 page with `header: { title: "Title", subtitle: 5, future: true }`, a page filter `{ id: "shared-filter", ... }`, a chart gadget<sup>G7</sup> `g1` with `ownFilters: [{ id: "shared-filter", ... }]`, and an unknown block `{ type: "timeline", id: "t1" }`:

- With default `isGadgetReadable` (all gadgets<sup>G7</sup> readable): `getNewerSourceFromJson` drops `subtitle: 5` and keeps `title: "Title"`; `NewerDocumentSchema` strips `future: true`, locks<sup>G9</sup> `timeline` as `unknown`, and parses `g1`; `dedupeNewerFilters` visits `g1` first, keeps `shared-filter` on `g1.ownFilters`, and removes `shared-filter` from `document.filters`. Result: `status: "newer"` with `filters: []` and `g1` intact.
- With `isGadgetReadable: () => false`: `_lockUnreadableGadgets` turns `g1` into `{ type: "unknown", raw: g1 }` before `dedupeNewerFilters` runs. Because `g1` is no longer a readable gadget<sup>G7</sup>, `seenFilterIds` stays empty and `document.filters` retains `shared-filter`.

| Behavior | Version 1 (`DocumentSchema`) | Version > 1 (`NewerDocumentSchema`) |
| --- | --- | --- |
| Unknown key on root, `header`, `style`, `filters`, or `fieldLinks` | Returns `status: "invalid"` (`z.strictObject`) | Stripped (`z.object`, `NewerFilterSchema`, `NewerFieldLinkSchema`) |
| Invalid optional `header` field (e.g., `subtitle: 5`), or invalid or duplicate page filter/field-link<sup>G6</sup> entry | Returns `status: "invalid"` | Omitted by `.catch(undefined)` / `_validEntries` while keeping valid siblings |
| Duplicate filter ID across page and gadget<sup>G7</sup> `ownFilters` | Returns `status: "invalid"` | Deduplicated by `dedupeNewerFilters` after `_lockUnreadableGadgets` |
| Missing or invalid required part (`header.title`, `style`, `blocks`) or duplicate block ID | Returns `status: "invalid"` with `problems[]` | Returns `{ status: "newer", version, document: undefined }` |

### 5.3 Why boundary checks run iteratively and exempt gadget settings and child blocks from own `__proto__` checks

Deeply nested JSON can overflow the JavaScript call stack before Zod produces a validation error. Three explicit-stack loops and one recursion depth cap prevent call-stack blowups:

- `DataPageJson.isJsonValue` traverses arbitrarily deep arrays and objects iteratively (tested with 3,000-level arrays in unknown blocks and 5,000-level arrays in `gadget.settings`).
- `DataPageJson._hasOwnProto` scans metadata and block shells<sup> G1</sup> iteratively (tested with 3,000-level deep metadata).
- `DataPageFieldSchemas.hasExcessiveListDepth` walks nested `list.items[].lists` iteratively and returns `true` when depth exceeds `MAX_LIST_DEPTH` (`100`), causing `_readBlock` to lock<sup>G9</sup> a 2,000-level list block as `unknown` before recursive `ListSchema` runs.
- `_readBlock` caps container<sup>G4</sup>/row/canvas<sup>G2</sup> nesting at `MAX_BLOCK_DEPTH` (`200`); anything deeper locks<sup>G9</sup> as `unknown` (a 2,000-level container chain parses cleanly to depth 200 and wraps the remainder as `unknown`, round-tripping identically).

`DataPageJson.hasBlockProto` deliberately skips `settings` on `gadget` blocks and skips `blocks` arrays on `container` blocks, row `columns`, and canvas<sup>G2</sup> `items`. Skipping `gadget.settings` preserves opaque settings objects that legitimately carry a `"__proto__"` JSON key (tested for both readable and unreadable gadgets<sup>G7</sup>). Skipping child `blocks` ensures an own `"__proto__"` on a child block locks<sup>G9</sup> only that child when `_readBlock` visits it, whereas an own `"__proto__"` directly on a row column shell still locks the enclosing row.

## 6. Shared tree helpers traverse, filter, repair, and pre-validate stored pages

This strand builds on the document structure (§4) and reader (§5) to provide shared traversal, mutation, structural repair, and pre-save diagnostics in `DataPageTree.ts` and `DataPageDocument.ts`.

### 6.1 Read and transform walkers visit every nested block in predictable order

Callers outside `DataPageDocument` do not walk `container.blocks`, `row.columns`, and `canvas.items` directly. Five facade helpers standardize traversal:

| Helper | Order and scope | Key detail |
| --- | --- | --- |
| `getBlocks(document)` | Pre-order (parent before children) across all containers<sup>G4</sup>, columns, and canvas<sup>G2</sup> items | Includes `unknown` blocks |
| `getIds(document)` | All block IDs, row column IDs, canvas<sup>G2</sup> item IDs, and `unknown.raw.id` (when string) | Used to avoid generating colliding IDs |
| `getGadgetBlocks(document)` | Pre-order list of every `DataPageGadgetBlock` at any depth | Excludes gadgets<sup>G7</sup> already locked<sup>G9</sup> as `unknown` |
| `getPictures(document)` | `cover`, `logo`, then filled `image` blocks in pre-order | Skips `picture: null` placeholders; returns `blockId: undefined` for cover and logo |
| `mapBlocks(document, update)` | Bottom-up (inner blocks replaced before their parent) | `update` sees already-updated children and must preserve placement compatibility |

### 6.2 `filterBlocks` rescales surviving row widths and keeps unknown rows or canvases from reopening when a row loses columns

`DataPageDocument.filterBlocks(document, isKept)` removes blocks where `isKept` returns `false`, prunes any column, canvas<sup>G2</sup> item, or container<sup>G4</sup> left with zero blocks, and falls back to `[DataPageTree.makeBlankParagraph()]` if nothing remains on the page. Two row-repair rules govern what happens when a row loses one or more columns.

#### `_makeFullRowWidths` rescales surviving column widths with cumulative boundaries

**File: `shared/models/DataPage/DataPageDocument/DataPageTree.ts`**

```typescript {10-14}
function _makeFullRowWidths(widths: readonly number[]): number[] {
  const total = widths.reduce((sum, width) => {
    return sum + width;
  }, 0);
  let sourceEnd = 0;
  let scaledEnd = 0;
  return widths.map((width, index) => {
    sourceEnd += width;
    const remainingColumns = widths.length - index - 1;
    const idealEnd = Math.round((sourceEnd * DATA_PAGE_WIDTH_UNITS) / total);
    const nextEnd = Math.min(
      Math.max(scaledEnd + 1, idealEnd),
      DATA_PAGE_WIDTH_UNITS - remainingColumns,
    );
    const result = nextEnd - scaledEnd;
    scaledEnd = nextEnd;
    return result;
  });
}
```

When two or more columns remain, their widths must remain positive integers that sum to `1200`. Naive per-column rounding followed by adjusting the final column either produces zero or negative widths on narrow columns or dumps all rounding error into the last column. `_makeFullRowWidths` instead tracks the cumulative source boundary `sourceEnd`, rounds each scaled boundary `idealEnd`, and clamps `nextEnd` to `[scaledEnd + 1, 1200 - remainingColumns]`. The lower bound guarantees every column gets at least width `1`; the upper bound reserves at least `1` unit for every remaining column; the final column always lands on `1200`.

**Worked example.** Start with an 802-column row of 801 columns of width `1` and one column of width `399`, and remove the width-399 column (`total = 801`). At column index 0 (`sourceEnd = 1`), `idealEnd = Math.round(1200 / 801) = 1` -> width `1`. At column index 1 (`sourceEnd = 2`), `idealEnd = Math.round(2400 / 801) = 3` -> width `2`. Continuing across all 801 surviving columns distributes the extra 399 units evenly: exactly 399 columns receive width `2` and 402 columns receive width `1`, summing to `1200` with every column positive.

#### `_repairRow` and `_keepRowWithBlankColumn` keep a row from collapsing when it holds an unknown row or canvas

**File: `shared/models/DataPage/DataPageDocument/DataPageTree.ts`**

```typescript {8-14}
function _repairRow(options: {
  row: DataPageRowBlock;
  columns: DataPageColumn[];
}): DataPageBlock[] {
  ...
  if (columns.length === 1) {
    const survivingColumn = columns[0]!;
    if (
      _getAllBlocks(survivingColumn.blocks).some((block) => {
        return block.type === "unknown" && isPageOnlyStoredBlock(block.raw);
      })
    ) {
      return [_keepRowWithBlankColumn({ row, survivingColumn })];
    }
    const [first, ...rest] = survivingColumn.blocks;
    // The space above belongs to the line, so what is left takes it over.
    return first === undefined
      ? []
      : first.type === "unknown" || row.spaceAbove === undefined
        ? [first, ...rest]
        : [{ ...first, spaceAbove: row.spaceAbove }, ...rest];
  }
  ...
}
```

Normally, when filtering leaves a row with one surviving column, `_repairRow` unwraps that column's blocks directly onto the page and transfers `row.spaceAbove` onto the first block (unless that block is `unknown`, which has no `spaceAbove`). However, if the surviving column contains (directly or inside a cell<sup>G3</sup> container<sup>G4</sup>) an `unknown` block whose `raw` payload is a valid page-level `row` or `canvas`, `isPageOnlyStoredBlock(block.raw)` returns `true`. Unwrapping that column onto the page would lift the `raw` row or canvas<sup>G2</sup> out of cell context, so the next `fromJson` would silently reopen it as a live block and could expose inner block IDs that collide with existing page IDs.

To prevent that silent unlock, `_keepRowWithBlankColumn` keeps the enclosing row with two columns: `survivingColumn` plus one vacated column from the original row refilled with `[makeBlankParagraph()]` (preserving original column order and ID when available, or synthesizing a column with `uuid()`), then rescales the two widths with `_makeFullRowWidths`.

### 6.3 `getStorageProblems` diffs the block tree positionally across a JSON round trip

Because `fromJson` converts invalid or misplaced blocks into `unknown` instead of rejecting the page, `fromJson(toJson(document))` still returns `status: "ready"` when an in-memory document contains a broken block (for example a gadget<sup>G7</sup> with `height: 10.5` or a row placed inside a column). `DataPageDocument.getStorageProblems(document)` closes this gap before save: it runs `_fromJson(DataPageJson.makeJsonFromDocument(document))`, immediately returning root problems if `status !== "ready"`, and otherwise calls `DataPageTree.getBlockTreeStorageProblems` to walk `beforeBlocks` and `afterBlocks` positionally.

**File: `shared/models/DataPage/DataPageDocument/DataPageTree.ts`**

```typescript {9-16,17-25,30}
function _getBlockTreeStorageProblems(options: {
  beforeBlocks: readonly DataPageBlock[];
  afterBlocks: readonly DataPageBlock[];
  depth?: number;
}): string[] {
  ...
  return beforeBlocks.flatMap((before, index) => {
    ...
    if (before.type === "unknown") {
      if (after.type === "unknown" || after.type === "gadget") {
        return [];
      }
      return [
        `Block ${after.id}: unknown block would be read as ${after.type}`,
      ];
    }
    if (after.type === "unknown") {
      const problems =
        depth > MAX_BLOCK_DEPTH
          ? ["nested too deeply"]
          : getStoredBlockProblems(
              DataPageJson.makeJsonFromBlocks([before])[0],
            );
      const ownProblems =
        problems.length > 0 ? problems : [`a ${before.type} cannot go here`];
      return [
        ...ownProblems.map((problem) => {
          return `Block ${before.id}: ${problem}`;
        }),
        ..._getLockedSubtreeProblems(_getInnerBlocks(before)),
      ];
    }
    ...
  });
}
```

Four cases make this diff exact without false positives:

- **Unknown block reopening (`before.type === "unknown"`):** If `after.type` is anything other than `"unknown"` or `"gadget"`, `getStorageProblems` reports `Block <id>: unknown block would be read as <type>` (catching, for example, an `unknown` block whose `raw` had an `undefined` extra key that `withOmittedUndefinedKeys` strips to match JSON serialization, or a valid page-level row or canvas<sup>G2</sup> sitting at page level). The `"gadget"` exemption is intentional: `_getStorageProblems` calls `_fromJson` without `isGadgetReadable`, so a gadget<sup>G7</sup> that the caller deliberately locked<sup>G9</sup> with `isGadgetReadable: () => false` reopens as `"gadget"` during this check and must not be flagged as a storage error.
- **Known block wrapping as unknown (`after.type === "unknown"`):** Reports `"nested too deeply"` when `depth > MAX_BLOCK_DEPTH`; otherwise calls `getStoredBlockProblems` at `place: "page"`. When `getStoredBlockProblems` returns empty (meaning the block is valid on its own, just forbidden in a cell<sup>G3</sup>), it reports `a <type> cannot go here`.
- **Inspecting children inside a broken container<sup>G4</sup> or row (`_getLockedSubtreeProblems`):** When a container or row locks<sup>G9</sup>, `_getLockedSubtreeProblems` checks each inner known block individually at `place: "page"`. As a result, a container with both an invalid `surface: "marble"` and a child paragraph with `spaceAbove: 1.5` reports both defects, while a broken or misplaced row with healthy children blames only the row.
- **Matching container<sup>G4</sup>/row/canvas<sup>G2</sup> recursion:** When `before` and `after` have the same `type` and `id`, `_getMatchingChildrenProblems` recurses into their children at `depth + 1`.

## 7. Deterministic fixtures cover every schema branch and repeatable random pages

This strand builds on `DataPageDocument` (§4, §6) to give both this package's tests and downstream editor, publishing, conversion, and search milestones reusable test data under `shared/models/DataPage/DataPageDocument/fixtures/`.

- **`makeFullDataPage({ gadget? })`** builds one deterministic page with fixed IDs covering every block type, formatting mark<sup>G10</sup>, filter mode (including `date_range` with `start` and `end`), field link<sup> G6</sup> with `ignoreEnding`, `hideTitle: true`, URL and file pictures, `wide: true` on images, gadgets<sup>G7</sup>, rows, and canvases<sup>G2</sup>, `hint` on paragraphs, headings, quotes, and list items, nested containers<sup>G4</sup>, and `unknown` blocks. Every returned part (including `gadget.settings`) is cloned with `structuredClone`, so tests that mutate the returned page cannot leak state into subsequent calls.
- **`createChooser(seed)`** implements a Mulberry32 deterministic PRNG (`int`, `oneOf`, `chance`, `list`, `id`), chosen because its 32-bit integer arithmetic produces the exact same sequence across Node, Deno, and every browser engine, so any failing seed reproduces deterministically.
- **`makeRandomDataPage({ seed })`** and `randomDataPagePartsHelpers.ts` compose `createChooser` to generate valid pages across edge-case strings (RTL Arabic text, non-breaking spaces, emoji, HTML characters, markdown prefixes), awkward `gadget.settings` (`null`, nested arrays, mixed casing), and nested layouts. The test suites run 3,000 seeds through JSON round-trips (`DataPageDocument.storage.test.ts`) and 500 seeds through `filterBlocks` + `getStorageProblems` (`DataPageDocument.walkers.test.ts`).

Across runtimes, storing and reading back 3,000 random pages on the current code in Deno (with `supabase/functions/chat/deno.json`) and in three headless browsers produced:

| Runtime | Output |
| --- | --- |
| Deno (chat function configuration) | `0 of 3000 pages changed` |
| Chromium | `chromium: 0 of 3000 pages changed` |
| Firefox | `firefox: 0 of 3000 pages changed` |
| WebKit | `webkit: 0 of 3000 pages changed` |

## 8. Unrelated documentation updates shipped on this branch

One documentation change is independent of the `DataPageDocument` TypeScript modules above and shipped on the same branch:

- **`docs/specs/2026-12-25-data-pages-design.md`** records later design-phase decisions across Data Pages<sup> G5</sup> milestones M02 through M24 (decision Q1 revising the early trial plan before the S1 user-testing stop point, plus 37 design-decision entries PX1 through PX95 covering concurrent-edit conflicts, copy naming, desktop save status, unused picture cleanup, row column limits, keyboard navigation, responsive stacking, chart limits, filter behavior, offline labels, phone views, deletion menus, and update-reload timing). None of these edits alter the M03 page-format contract in section 7 of that spec.

## 9. Decisions

- **Individual invalid, unknown, misplaced, or unreadable blocks are wrapped as uneditable `{ type: "unknown", raw }` blocks rather than rejecting the whole page.** Rejected rejecting the entire page on any unrecognized or malformed block because forward compatibility requires older builds to preserve newer blocks untouched on save and isolating one broken block keeps the rest of the page usable; pre-save `getStorageProblems` catches authoring bugs before writing. Evidence that would reverse this: data showing silent locking<sup>G9</sup> hides corruption despite `getStorageProblems`, or a product rule forbidding partially readable pages.
- **Pages saved by a newer app version (`version > 1`) open read-only through a distinct `status: "newer"` result without saving, rather than failing as `status: "invalid"`.** Rejected returning `status: "invalid"` for every `version > 1` page because sections 7 and 13 of `docs/specs/2026-12-25-data-pages-design.md` require opening newer pages read-only with a reload prompt so older builds can view readable content without overwriting newer data; whether `fromJson` should also salvage partial previews when optional header fields, filters, or field links<sup> G6</sup> fail validation or filter IDs collide is open in §11 Question 1. Evidence that would reverse this: a product decision replacing read-only newer-version previews with a hard upgrade wall that refuses to open any `version > 1` page.
- **Page containers<sup>G4</sup> (`DataPageContainerBlock`) and cell<sup>G3</sup> containers (`DataPageCellContainerBlock`) are separate types, and rows and canvases<sup>G2</sup> are forbidden inside row columns and canvas items.** Rejected a single recursive generic `Container<Inside>` type because TypeScript rejects the self-referential generic alias, and rejected rows inside columns to avoid nested multi-column layouts and recursive collapse edge cases. Evidence that would reverse this: a product requirement for nested rows or canvas areas inside columns.
- **Row column widths and canvas<sup>G2</sup> horizontal coordinates use integer `1200`ths (`DATA_PAGE_WIDTH_UNITS = 1200`), and non-empty structural arrays (`blocks`, `marks`, `list.items`, `lists`) reject empty arrays while `canvas.items`, `filters`, and `fieldLinks` may be empty and strings retain `""`.** Rejected floating-point percentages to avoid rounding drift on resize and rescaling, and rejected empty arrays on those structural fields so each logical page has one canonical stored shape while empty strings remain available for enabled-but-unfilled header and hint fields. Evidence that would reverse this: a need for finer than 1/1200 column granularity or a distinct stored state for truly blockless containers<sup>G4</sup>.
- **Filter IDs must be unique across page filters and every gadget's<sup>G7</sup> own filters (`ownFilters`) in version 1, checked separately from structural block IDs and field-link<sup>G6</sup> IDs.** Rejected allowing duplicate filter IDs across gadgets and page filters because `pageFilters: { except }` and URL state address filters by ID. Evidence that would reverse this: changing filter references to scope gadget filters strictly by `(blockId, filterId)`.
- **JSON validity, own `__proto__` keys, and list nesting depth (`MAX_LIST_DEPTH = 100`) run in explicit-stack iterative loops while `_readBlock` caps recursive block nesting at `MAX_BLOCK_DEPTH = 200`, and `gadget.settings` remains opaque.** Rejected unbounded recursion on arbitrary input to avoid call-stack overflow on malicious or malformed deep inputs, and rejected validating `gadget.settings` inside `DataPageDocument` so gadget<sup>G7</sup> schemas remain decoupled and arbitrary keys (including `__proto__`) inside settings round-trip unchanged. Evidence that would reverse this: legitimate pages exceeding 100 nested list levels or 200 nested containers<sup>G4</sup>, or moving gadget schema validation into the core format.

## 10. Deliberately not handled

- **Editor adapter and UI:** No TipTap/ProseMirror adapter, page editor, reading view, or route is included in this change; `DataPageDocument` has no callers outside its own folder yet.
- **Database tables and migrations:** No Supabase schema, RLS policies, or draft/publication tables are added here.
- **Gadget<sup>G7</sup>-specific settings validation:** `DataPageGadgetBlock.settings` accepts any JSON value other than `undefined`; each gadget type will supply its own schema and `isGadgetReadable` predicate in later milestones.
- **Legacy dashboard conversion:** Converting existing Puck dashboards<sup> G12</sup> to `DataPageDocument` is out of scope for this change.
- **Committed cross-runtime verification runner:** The branch runs its 91 tests in Vitest under Node (`node-shared`); no Deno or Playwright cross-runtime harness script is committed in the repository.
- **Deno edge function `uuid` import mapping:** `DataPageTree.ts` imports `uuid` from `shared/lib/uuid.ts`, which imports `"uuid"`. The root `deno.json` does not map `"uuid"` (local `deno check` resolves it via `package.json`, while deployed Supabase edge functions use their own `deno.json`), so any edge function that imports `DataPageDocument` must include `"uuid": "npm:uuid@11"` in its own `deno.json` (as `supabase/functions/chat/deno.json` does).

## 11. Open questions

These choices are not settled. Merging this change as it is chooses the option labeled "No action required".

1. **When a page saved by a newer app version (`version > 1`) has unreadable optional header fields, unreadable filters or field links<sup> G6</sup> between data sources, or colliding filter IDs, should `DataPageDocument.fromJson` drop those entries to return a partial read-only preview, or omit the preview?**
   - **Recommendation:** Salvage the readable parts on a best-effort basis and return a read-only preview (`status: "newer"` with `document` set). Sections 7 and 13 of `docs/specs/2026-12-25-data-pages-design.md` already specify opening newer pages read-only with a reload prompt rather than always failing; dropping an unreadable optional header field, invalid filter or field link<sup> G6</sup>, or colliding filter ID (keeping the first readable gadget's<sup>G7</sup> own filter and dropping the colliding page filter or later gadget's own filter) lets readers see a mostly readable page instead of a blank reload screen while saving and publishing stay disabled.
     - **No action required.** `_readNewerJson` in `DataPageDocument.ts`, `DataPageJson.getNewerSourceFromJson`, and `DataPageTree.dedupeNewerFilters` already implement this recovery, and still return `document: undefined` when `header.title`, `style`, or `blocks` cannot be read or structural block IDs repeat.
   - **Alternative:** Keep dropping unreadable optional header fields, but omit the preview (`document: undefined`) whenever any page filter or field link<sup> G6</sup> fails version 1 parsing or filter IDs collide across page filters and gadgets<sup>G7</sup>. A missing subtitle is harmless on a read-only preview, whereas silently dropping a newer filter, a field link, or a colliding page filter can make charts show unfiltered or differently filtered numbers without telling the reader.
     - **Required before merging:** The author removes `_validEntries` filtering of `filters` and `fieldLinks` in `DataPageJson.getNewerSourceFromJson`, updates `NewerDocumentSchema` in `DataPageDocument.ts` to validate `filters` and `fieldLinks` with `NewerFilterSchema`, `NewerFieldLinkSchema`, and `includeFilterIds: true`, removes `DataPageTree.dedupeNewerFilters` from `DataPageTree.ts`, and updates `DataPageDocument.compatibility.test.ts` and `DataPageDocument.newerPreview.test.ts`.
   - **Alternative:** Omit the preview (`document: undefined`) whenever any known version 1 field in `header`, `filters`, or `fieldLinks` fails validation or filter IDs collide, returning a read-only preview only when a newer page differs by additive unknown keys or unknown blocks. Omitting the preview avoids both silent filter loss and missing header fields, at the cost of showing only the reload prompt for more newer pages.
     - **Required before merging:** The author removes `DataPageJson.getNewerSourceFromJson` from `DataPageJson.ts` (passing `{ ...json, version: DATA_PAGE_VERSION }` directly to `NewerDocumentSchema`), updates `NewerDocumentSchema` in `DataPageDocument.ts` to validate `filters` and `fieldLinks` with `NewerFilterSchema`, `NewerFieldLinkSchema`, and `includeFilterIds: true`, removes `DataPageTree.dedupeNewerFilters` from `DataPageTree.ts`, and updates `DataPageDocument.compatibility.test.ts` and `DataPageDocument.newerPreview.test.ts`.

2. **Should inline links in Data Page<sup> G5</sup> text allow only `http:`, `https:`, and `mailto:`, or also allow `tel:` phone links?**
   - **Recommendation:** Allow only `http:`, `https:`, and `mailto:`, reusing `isSafeLinkHref` from `shared/models/RichTextDocument/RichTextDocument.ts`. Data Pages<sup> G5</sup> then share the same link allowlist as case comments, no existing requirement or codebase caller uses `tel:` links, and adding `tel:` later is non-breaking for stored pages whereas removing an allowed scheme later breaks pages already saved with it.
     - **No action required.** `DataPageFieldSchemas.ts` already validates `link` marks<sup>G10</sup> with `isSafeLinkHref`, and `DataPageDocument.types.ts` documents web and email links only.
   - **Alternative:** Also allow `tel:` links so authors of public reports or clinic pages read on phones can include clickable phone numbers, and any `tel:` link carried over from a legacy Puck dashboard<sup> G12</sup> does not lock<sup>G9</sup> its text block. Widening the check only in `DataPageFieldSchemas.ts` splits Data Pages<sup> G5</sup> from case comments; widening `SAFE_LINK_HREF_PATTERN` in `RichTextDocument.ts` allows `tel:` in case comments too.
     - **Required before merging:** The author allows `tel:` in `DataPageFieldSchemas.ts` (or in `SAFE_LINK_HREF_PATTERN` in `shared/models/RichTextDocument/RichTextDocument.ts` if case comments should share it), updates the `DataPageMark` comment in `DataPageDocument.types.ts`, and adds `tel:` test coverage in `DataPageDocument.storage.test.ts`.

3. **When stored JSON contains a text block with a disallowed link scheme, should `DataPageDocument.fromJson` lock<sup>G9</sup> the whole text block as an uneditable `unknown` block, or strip only the `link` mark<sup>G10</sup> while keeping the text?**
   - **Recommendation:** Lock<sup>G9</sup> the whole text block as `unknown` in `DataPageDocument.fromJson`, and leave link-mark<sup>G10</sup> stripping to authoring and conversion boundaries (the editor adapter and legacy dashboard converter). Keeping `fromJson` lossless ensures an older app version that opens and saves a page created by a newer build with a newly allowed scheme (such as `tel:`) preserves the raw block untouched instead of permanently stripping the link, matches section 7 of `docs/specs/2026-12-25-data-pages-design.md` (which keeps any block whose fields do not fit as `unknown`), and mirrors how `RichTextDocument.ts` rejects unsafe links in storage while `SafeLink.ts` strips them in the editor.
     - **No action required.** `DataPageFieldSchemas.ts` and `DataPageBlockSchema.ts` already lock<sup>G9</sup> any text block containing a disallowed `href` as `unknown`.
   - **Alternative:** Keep locking<sup>G9</sup> in `DataPageDocument.fromJson`, and record in the product spec that the M05 editor adapter and M12 legacy dashboard converter must strip disallowed `link` marks<sup>G10</sup> while keeping the link text so pasted text and converted dashboards never produce locked text blocks that block publishing.
     - **Required after merging:** The reviewer updates the M05 and M12 sections of `docs/specs/2026-12-25-data-pages-design.md` (or files follow-up tasks for those milestones) to require stripping disallowed `link` marks<sup>G10</sup> while keeping text during editor input and legacy conversion.
   - **Alternative:** Strip disallowed `link` marks<sup>G10</sup> inside `DataPageDocument.fromJson` while keeping the text run, so one unsupported link never locks<sup>G9</sup> a whole paragraph or list or blocks publishing. Choosing this makes `fromJson` mutate stored content on read (permanently dropping links from any scheme a newer app version later allows if an older build saves the page) and would not be flagged by `DataPageTree.getBlockTreeStorageProblems` unless that check also diffs inline marks, because it currently checks only whether each block's `type` or `id` changes across a round trip.
     - **Required before merging:** The author updates `InlinesSchema` in `DataPageFieldSchemas.ts` (or adds a pre-parse pass in `DataPageBlockSchema.ts`) to drop disallowed `link` marks<sup>G10</sup> and omit an empty `marks` array while keeping `text`, updates `DataPageTree.getBlockTreeStorageProblems` if stripped links should count as storage problems, and updates the `javascript:` link test in `DataPageDocument.storage.test.ts`.

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

This change adds no UI, routes, or database schema. Exercise it through the unit test suites, type-checker, and linter from the repository root:

1. Run all seven `DataPageDocument` unit test suites, which cover full-fixture round trips, 3,000 random page round trips, forward compatibility, newer-version filter collisions, deep nesting, positional storage problem checks, and 500 random `filterBlocks` repair round trips:

   ```sh
   pnpm exec vitest run shared/models/DataPage/DataPageDocument/__tests__/
   ```

   Confirm all 7 test files (91 tests) pass.

2. Run TypeScript type-checking across the workspace, including Deno checking of `shared/`:

   ```sh
   pnpm type-check
   ```

   Confirm exit code 0 with no errors.

3. Run the linter across the new `DataPageDocument` folder:

   ```sh
   pnpm exec oxlint shared/models/DataPage/DataPageDocument/
   ```

   Confirm zero errors and zero warnings.

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Block shell | A layout block's own top-level properties (such as a row's column widths or a container's<sup>G4</sup> title and surface) excluding its child `blocks` arrays. `fromJson` validates the shell first, then reads each child block separately. |
| **G2** Canvas (canvas area) | A page-level layout block (`DataPageCanvasBlock`) with a fixed pixel height where items are placed freely by `(x, y)` coordinates and later items draw over earlier ones. Horizontal coordinates use integer units out of `1200`. |
| **G3** Cell-level block (cell) | A block allowed inside a row column, a canvas<sup>G2</sup> item, or a container<sup>G4</sup> nested inside either one (`DataPageCellBlock`). Cell-level blocks include text, images, gadgets<sup>G7</sup>, unknown blocks, and cell containers, but never rows or canvases. |
| **G4** Container | A titled or tinted box (`DataPageContainerBlock` at page level, `DataPageCellContainerBlock` inside a cell<sup>G3</sup>) that groups one or more blocks under a shared visual surface and optional max width. |
| **G5** Data Page | An Avandar page combining rich text, images, layout blocks, filters, and interactive gadgets<sup>G7</sup> in a single document. Stored as a versioned `DataPageDocument` JSON payload independent of any specific editor. |
| **G6** Field link (field-link) | A page-level rule (`DataPageFieldLink`) declaring that columns across different datasets or case types represent the same value under different names, with an optional suffix (`ignoreEnding`) to strip when matching. |
| **G7** Gadget | An interactive visualization or widget block (`DataPageGadgetBlock`), such as a chart, map, or KPI number, placed on a Data Page<sup> G5</sup>. Its `settings` payload is opaque JSON validated by the gadget renderer rather than by `DataPageDocument`. |
| **G8** Inline run (inline text run) | A single segment of text (`{ type: "text" }` in `DataPageInline`, alongside `hardBreak` line breaks) inside a paragraph, heading, quote, or list item, carrying optional formatting marks<sup>G10</sup> such as bold or a link. |
| **G9** Lock | To wrap an unrecognized, malformed, misplaced, or unreadable block as `{ type: "unknown", raw }` when reading stored JSON. A locked block cannot be edited, keeps sibling blocks usable, and writes `raw` back verbatim on save. |
| **G10** Mark | An inline text formatting attribute (`DataPageMark`) attached to a text run, such as `bold`, `italic`, `underline`, `strike`, `code`, or a `link` with an allowed `href`. |
| **G11** Page-level block | A block allowed directly on a Data Page<sup> G5</sup> or inside a page-level container<sup>G4</sup> (`DataPageBlock`). Includes every cell-level block<sup> G3</sup> plus page-level containers, rows, and canvases<sup>G2</sup>. |
| **G12** Puck dashboard | An older Avandar dashboard built with the Puck editor library, predating Data Pages<sup> G5</sup>. Converting Puck dashboards to `DataPageDocument` is handled in a later milestone. |
| **G13** Structural ID (structural block ID) | The unique identifier on every block, row column, canvas<sup>G2</sup> item, and `unknown.raw.id` (when a string) across a page. Kept unique separately from filter IDs and field-link<sup>G6</sup> IDs so block addressing never collides. |

</small>
