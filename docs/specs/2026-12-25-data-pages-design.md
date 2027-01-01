# Pages: product spec

- **Status:** approved by the owner, 2026-12-26.
- **Repository:** `avandar`, base branch `develop`.
- **Delivery:** 32 milestones, one pull request each, in 14 waves and three `/software-factory` runs. No implementation plans exist yet. Each run starts by writing the plans for its own milestones from this spec.
- **Companion files,** part of this spec:
  - [Interaction design](2026-12-25-data-pages-interaction-design.md): how writing, arranging, clicking, publishing and templates behave.
  - [Rename reference](2026-12-25-data-pages-rename-reference.md): every old and new name, saved data, and the production steps.
- **Prototype and trial:** `prototype.html` in the approved proposal packet (kept outside this repository) shows the intended look and behavior. The branch `feat/data-pages-trial` holds a working in-app trial. Milestones take code from it. The branch itself is never merged.

## 1. Outcome

**Dashboards become Pages.** A page is a document you write and lay out by hand. Click a chart, and the rest of the page filters to match.

- **Write:** click and type. `/` adds anything, including every Avandar gadget.
- **Arrange:** drag a block beside another, drag gaps and edges to size things, or use a free canvas area.
- **Start from a template:** Blank, Dashboard, Article or blog post, Year-end wrap-up, Donor report.
- **Filter:** by a page filter, or by clicking a bar, a point, a row or a place.
- **Publish safely:** what readers see changes only when the author says so, and the author decides what visitors can filter.

Puck, the current editor, is removed. In code and in the database the thing is called a **data page**. People only ever see "Pages".

## 2. Not in this product

| Left out | Instead |
| --- | --- |
| AI writing whole pages | Separate work. The chat can still add one block to a page |
| Editing by touch drag | The block menu does everything without dragging |
| Templates people save themselves | "Make a copy" |
| Two people typing in one page at once | The second save is stopped and nothing is lost |
| Another page's chart embedded live | "Copy block" |
| Guessed links between datasets | Suggestions that wait for a click |
| Publishing a page together with the pages it links to | A warning when readers cannot open a linked page |
| Link preview cards, blog index, feeds, scheduling, search engine settings | Preview cards are the first thing to add after this |
| Cropping, a picture library, tables typed by hand | Covers are cut from the middle |

## 3. Milestones and waves

A **milestone** is one pull request that can be checked on its own. A **wave** is a group of milestones that do not depend on each other, so they can be built at the same time. Work inside a run does not wait for merges: a pull request can be stacked on one that is still open.

### Run 1: the new editor, finished but switched off (M01 to M18)

| Wave | Milestones | What exists afterwards |
| --- | --- | --- |
| 1 | M01 Publishing keeps what the author chose · M02 The app waits out an update · M03 The page format | Safer publishing, an app that survives the rename, and the format everything else uses |
| 2 | M04 The rename to data pages · M05 Type on a page | Final names everywhere. A page you can type on |
| 3 | M06 Side by side and resizing · M07 Gadgets on real data · M08 Pages are saved in the workspace | A page with real charts and maps, laid out by hand and saved |
| 4 | M09 Canvas area, snapping, row templates · M10 Page filters · M11 Pictures | The editor's full range |
| 5 | M12 Converting old dashboards: dry run · M13 Page setup, templates and page type | A report on what converting old dashboards would change. Five templates, three widths |
| 6 | M14 Reader and phone · M15 The list of pages | A page people can read, and a list to manage pages |
| 7 | M16 Publish and update | Public and shared pages, separate from drafts |
| 8 | M17 Save as PDF · M18 Save, map, chat and search work with pages | Everything needed to replace the old editor |

**Then S1: five people try it.** The owner decides when run 2 starts.

### Run 2: everyone moves, and pages answer clicks (M19 to M29)

| Wave | Milestones | What exists afterwards |
| --- | --- | --- |
| 9 | M19 Everyone moves to the new editor · M20 Click to filter · M21 Linked page card and copy block | Old dashboards open in the new editor |
| 10 | M22 "Dashboards" becomes "Pages" · M23 Convert the remaining pages · M24 Clicks across datasets and live maps · M25 More gadgets | What people see is renamed. No page is left in the old format |
| 11 | M26 Remove Puck · M27 Links that carry the filter · M28 Public maps follow filters · M29 The server for visitor filters | Puck is gone. A server can answer for a published page |

**Then S2: the owner sets up the server.** They create the hosted service, read its measured cost, and set the monthly allowance.

### Run 3: visitors filter without getting the data (M30 to M32)

| Wave | Milestones | What exists afterwards |
| --- | --- | --- |
| 12 | M30 Approved data on our servers | Visitors filter charts, numbers and tables without downloading the data |
| 13 | M31 Maps on our servers | The same for maps |
| 14 | M32 Full data, refreshed hourly | Published pages that keep up |

### What each milestone needs

Sizes are source lines and are a floor: 31,700 to 45,500 in total, without M04's scripted part. The proposal's figures added up to about 19,000 to 27,000 and left some parts unsized. Expect about as much again in tests, less for M04. "Trial" is how much of it already exists on the trial branch, about 8,800 lines.

| ID | Milestone | Needs | Wave | Source lines | Trial |
| --- | --- | --- | --- | --- | --- |
| M01 | Publishing keeps what the author chose | None | 1 | 500 to 800 | |
| M02 | The app waits out an update | None | 1 | 200 to 300 | |
| M03 | The page format | None | 1 | 900 to 1,200 | 700 |
| M04 | The rename to data pages | M01, M02 | 2 | 2,300 to 3,000 by hand, about 1,000 files by script | |
| M05 | Type on a page | M03 | 2 | 2,800 to 3,500 | 2,300 |
| M06 | Side by side and resizing | M05 | 3 | 3,000 to 3,800 | 2,800 |
| M07 | Gadgets on real data | M04, M05 | 3 | 2,000 to 3,000 | 1,700 |
| M08 | Pages are saved in the workspace | M04, M05 | 3 | 900 to 1,300 | 100 |
| M09 | Canvas area, snapping, row templates | M06, M07 | 4 | 1,000 to 1,400 | 1,000 |
| M10 | Page filters | M07 | 4 | 900 to 1,400 | 200 |
| M11 | Pictures | M08 | 4 | 700 to 1,000 | |
| M12 | Converting old dashboards: dry run | M10 | 5 | 700 to 1,000 | |
| M13 | Page setup, templates and page type | M07, M09, M11 | 5 | 900 to 1,300 | |
| M14 | Reader and phone | M10, M13 | 6 | 900 to 1,300 | |
| M15 | The list of pages | M13 | 6 | 600 to 900 | |
| M16 | Publish and update | M14 | 7 | 1,000 to 1,500 | |
| M17 | Save as PDF | M16 | 8 | 400 to 600, and removes about 1,700 | |
| M18 | Save, map, chat and search work with pages | M16 | 8 | 900 to 1,300 | |
| M19 | Everyone moves to the new editor | M12, M15, M17, M18 | 9 | 600 to 900 | |
| M20 | Click to filter | M16 | 9 | 600 to 900 | |
| M21 | Linked page card and copy block | M16 | 9 | 350 to 550 | |
| M22 | "Dashboards" becomes "Pages" | M19 | 10 | 250 to 350, plus 833 translations | |
| M23 | Convert the remaining pages | M19 | 10 | 300 to 500 | |
| M24 | Clicks across datasets and live maps | M20 | 10 | 900 to 1,400 | |
| M25 | More gadgets | M20 | 10 | 1,300 to 1,900 | |
| M26 | Remove Puck | M22, M23 | 11 | 200 to 400, and removes about 8,000 | |
| M27 | Links that carry the filter | M21, M22, M24 | 11 | 600 to 900 | |
| M28 | Public maps follow filters | M24 | 11 | 900 to 1,300 | |
| M29 | The server for visitor filters | M24 | 11 | 1,500 to 2,200 | |
| M30 | Approved data on our servers | M28, M29 | 12 | 1,300 to 2,000 | |
| M31 | Maps on our servers | M30 | 13 | 800 to 1,300, and moves about 4,300 | |
| M32 | Full data, refreshed hourly | M31 | 14 | 1,500 to 2,300 | |

M20 and M21 could start after wave 7. They wait for S1, because S1 can change the editor.

### The tests with people

**Before S1, there is no test with people.** No one tries the branch `feat/data-pages-trial`. Instead, in M06, M09 and M10 the built page is tried in a browser from the point of view of a non-technical person, while it is built and again when it is reviewed. Each time covers as much of this as the milestone supports: build a paragraph, four numbers, a tall map beside two charts, and a filter. What this finds is fixed in the same milestone. S1 is the first test with people.

**S1, after wave 8.** M01 to M18 are merged and running on staging. First the owner rebuilds one real dashboard there. Then five non-technical people who have never seen it each do three tasks, with nobody helping:

1. Build a page with a paragraph, four numbers, a tall map beside two charts, and a filter. Make one chart ignore the filter. Check the page on a phone.
2. Add a canvas area, and place a number on top of a map.
3. Make a donor report from the template, publish it, and save the PDF.

**It passes** when at least four of the five finish the first and third. If fewer do, the fixes are built and five new people try again. Problems with the canvas are fixed, but do not hold back the switch.

### Production releases

Merging to `develop` puts work on staging. Production changes only when the owner releases to `main`. Five releases carry a condition.

| Release | Carries | Condition |
| --- | --- | --- |
| P1 | M01, M02, and anything else merged by then | As soon as both are merged. It starts a 14-day wait |
| P2 | M04, the rename | At least 14 days after P1. Pull requests #380 and #383 are merged. The branch `feat/ava-873-dashboard-chat-title-placement` is merged or closed. Rehearsed on staging. About 5 to 10 minutes of interruption, run by the owner from the [rename reference](2026-12-25-data-pages-rename-reference.md#production-steps) |
| P3 | M08 and anything else merged by then | After P2. It starts a second 14-day wait, so that open tabs learn to say "Reload to open this page" |
| P4 | M19 and M22 together | At least 14 days after P3. S1 passed. The owner has read the dry-run report on real pages |
| P5 | M26 | The owner has run the conversion on staging and production, and the read-only check finds no page left in either |

- **Before P2, only M01, M02, M03, M05 and M06 can merge.** Everything else needs M04, and M04 merges last before P2: merging it renames the staging database, which is the rehearsal. From that moment until P2, an urgent fix for production starts from `main`, not from `develop`.
- **Milestones stacked on M04 keep being built** while it waits. Bringing them up to date is cheap, because M04's scripted part can be run again instead of merged by hand.
- **Until P4 the new editor is off in production.** The flag `enable-data-pages` turns it on. The owner adds it to staging's `VITE_FEATURE_FLAGS` when M08 merges.
- **M19 and M22 merge one right after the other,** with no release in between.
- **After P4, problems are fixed forward.** The previous website cannot open pages that were created or edited in the new editor.

## 4. Constraints

**Safety**

- No agent writes to the production database or storage, changes the website host's settings, or emails customers. Each production step is a command or click path the owner runs, with a dry run, a backup check and a way back.
- Published data never widens by accident. When a rule cannot be applied, publishing stops and says why.
- A draft can be read only by people who can edit the page.
- No page is saved in a form that a later version could not read.

**Product**

- What people read says "page", never "data page", "gadget", "cross-filter", "join" or "concept". "SQL" appears only under "Advanced". New text goes through Lingui, in all 8 languages.
- Everything works by keyboard and from the block menu. Layout mirrors in Arabic. Contrast and focus meet WCAG AA.
- Whatever a dashboard can do without internet today, a page can do too.
- Charts, maps, tables, sharing, slugs, QR codes and audiences keep working as they do now, except where this spec says otherwise.

**Engineering**

- The [repository rules](../../AGENTS.md) apply. Schema work is done on an isolated local database (`ava supabase switch`).
- No new editor or layout library. Tiptap 3 is already installed.
- Any milestone that draws something new goes through the `impeccable` skill's shape and polish steps, on Opus 5.6 at extra high effort, before its plan is final. Those milestones are marked **Design** below.

### Rules that keep parallel milestones apart

1. **Generated files do not count as shared edits.** Translation catalogs, `routeTree.gen.ts`, `database.types.ts` and the desktop SQL are regenerated after bringing a branch up to date, never merged by hand.
2. **M03 defines the whole format,** including fields that later milestones use. Later milestones do not change it.
3. **M05 gives every part of the page its own file:** page bar, header, filter bar, block handles, block menu, gadget frame, picture block, canvas area, and storage. Parts that are not built yet show a locked block or nothing. M06 to M11 each replace their own files.
4. **Lists that several milestones extend** (the gadget list and the add menu) hold one line per entry, so adding one is a one-line change.
5. **New tables are named `data_pages__*`** from the first day, even while the main table is still `dashboards`.
6. **At most two milestones per wave change the database,** because each needs its own local database.
7. **A migration gets a new timestamp just before its pull request merges,** and `pnpm db:validate-migrations` passes. Staging accepts migrations that are out of order. Production may not, and nothing in CI checks it.

## 5. Architecture

```text
                      shared/models/DataPage
             ┌──────── DataPageDocument ────────┐
             │   the stored page, no editor in it│
             │                                   │
   editor adapter                          gadget descriptors
   (only place that knows Tiptap)          (what a gadget needs and allows)
             │                                   │
     Editor (Tiptap)      Reader (our React)     makePublishPlan
     writes the draft     screen, phone, print   what goes public, and why not
             │                  │                        │
             ▼                  ▼                        ▼
   data_pages__drafts    GadgetDataSource     data_pages__publications
   (editors only)        live │ published │ server    + files in data-pages/
```

| Piece | Choice | Reason |
| --- | --- | --- |
| Stored page | `DataPageDocument`, our own versioned format | Changing editors again means writing one adapter |
| Editor | Tiptap 3 | Real text editing and undo. Already in the repo |
| Layout | Our own `row` and `column` nodes. A column holds a stack. No rows inside columns | No open-source column extension fits |
| Drag handle, canvas drag and resize | Our own | The official handle needs collaboration packages. The trial needed no new library |
| Gadgets | One `gadget` block plus a contract | A new gadget needs no editor change |
| Gadget hosting | One lasting DOM element per block, owned outside the editor | A moved map keeps its zoom instead of reloading |
| Reader and PDF | Our own React renderer over the format | Public pages load no editor |
| Published page | A row in `data_pages__publications` beside the published files | Search can read it, and it switches together with the data |

### Where code lives

| Path | Holds |
| --- | --- |
| `shared/models/DataPage/DataPageDocument/` | The format, its validator, and functions that walk a page |
| `shared/models/DataPage/gadgets/` | Gadget descriptors: settings, needs, what may be published. No React |
| `shared/models/DataPage/publishing/` | `makePublishPlan`, publish settings |
| `shared/models/DataPage/filters/` | Matching filters to gadgets, and turning them into queries. No browser code |
| `src/views/DataPageView/document/`, `editor/`, `layout/`, `page/`, `gadgets/`, `widgets/`, `reader/` | The adapter, the editor, its geometry, the page around it, gadget views, their hosting, and the reader |
| `src/views/DataPageView/conversion/` | Old dashboards to pages. Deleted with Puck in M26 |
| `src/clients/dataPages/` | Drafts, publishing, pictures (after M04) |

## 6. Stored data

Names are the final ones. M01 lands before the rename and points at the table while it is still called `dashboards`. The rename carries the link along.

| Table | Holds | Who can read | Who can write | On the desktop | From |
| --- | --- | --- | --- | --- | --- |
| `data_pages` | One row per page: name, owner, visibility, slug, current `snapshot_revision`, `page_type`. `config` holds the old Puck page | As today: members with access, and anyone when public | As today | Synced | M04, M13 |
| `data_pages__publish_settings` | `settings jsonb`: restrictions, and later approved case fields and the visitor filtering choice | People who can edit the page | The same | No | M01 |
| `data_pages__drafts` | `document jsonb`, `revision bigint`, `original_config jsonb`, `updated_at`, `updated_by` | People who can edit the page | The same, through the functions below | Synced | M08 |
| `data_pages__publications` | Key `(data_page_id, snapshot_revision)`, `document jsonb`, `draft_revision bigint`, `published_at` | Whoever can open the page, and only the row matching the page's current `snapshot_revision` | Insert and delete: whoever may write or delete that revision's files in storage, including the admin rule for public pages. Never updated | Synced | M16 |
| `data_pages__publication_queries` | The private record of what the server may run for one publication | Server only | Server only | No | M29 |
| `workspaces__page_query_usage` | Server answers used per workspace and day | Workspace members | Server only | No | M30 |

| Bucket | Path | Readable by | From |
| --- | --- | --- | --- |
| `published`, `published-private` | `data-pages/<page>/revisions/<revision>/datasets/<dataset>.parquet` and `.../maps/<map>.json` | As today: whoever can open the published page | M04 |
| The same | `.../pictures/<file>` | The same | M11 defines it, M16 fills it |
| The same | `.../results/<block>.json`: what a block shows before anyone filters, and while filters are paused | The same | M30 |
| The same | `.../cases/<case type>.parquet`: approved fields of the cases the page can show | The same | M25 |
| `data-page-pictures` | `<page>/<file>` | People who can edit the page | M11 |
| `published-server` | `data-pages/<page>/revisions/<revision>/...`: approved data | Server only | M30 |
| The same | `datasets/<dataset>/...`: hourly copies | Server only | M32 |

**Rules that always hold**

1. **How to tell the format.** Editors: a page is in the new format when it has a draft row. Everyone else: when it has a publication row, or when `config` is `{}`. A page made in the new editor has `{}` from the start. A converted page gets `{}` the first time it is published in the new format.
2. JSON in the new tables is stored exactly as written. No key is renamed on the way in or out.
3. **`data_pages.name` is the title readers see.** While a page is neither published nor being published, it follows the draft's title. After that, only publishing changes it. Editors' lists show the draft's title.
4. Every save names the revision it started from. If the stored revision is different, nothing is written. A trigger refuses any other way of changing a draft.
5. `snapshot_revision` is the only switch. Changing it makes the new document, data, maps and pictures visible together.
6. Unpublishing hides the document and files at once, and then deletes them.
7. The first time an old page is saved in the new format, its `config` is copied to `original_config`. Visitors keep seeing the old version from `config` until the page is published again or M23 converts it.
8. `page_type` is one of `blank`, `dashboard`, `article`, `wrapup`, `donor_report`. It defaults to `dashboard`, and from M26 to `blank`. The new editor always sends a value.
9. A chart's settings keep only its current query, wherever a page is stored.

**Functions the client calls**

| Function | Behavior |
| --- | --- |
| `rpc_data_pages__create(workspace, name, document, page_type)` | Creates the row and its draft together. Returns the page id |
| `rpc_data_pages__save_draft(page, expected_revision, document, page_type or null)` | Saves and returns the new revision. Expected revision 0 means there is no draft yet. A different stored revision raises `stale_draft`. Changes `name` only when rule 3 allows it and the title is different. A null type leaves the type alone |

`page_type` joins both functions in M13. Both run as the caller, so access rules apply.

## 7. The page format

`DataPageDocument` version 1. This is the contract for M03. Later milestones use it as it is.

```ts
type FieldTarget =
  | { datasetId: string; columnName: string }
  | { caseTypeId: string; fieldId: string };              // "case": the case itself
type Mark =
  | { type: "bold" | "italic" | "underline" | "strike" | "code" }
  | { type: "link"; attrs: { href: string } };
type Inline =
  | { type: "text"; text: string; marks?: Mark[] }
  | { type: "hardBreak" };
type ListItem = { content: Inline[]; hint?: string; lists?: List[] };
type List = { ordered: boolean; start?: number; items: ListItem[] };

type Base = { id: string; spaceAbove?: number };            // pixels
type Picture = { fileId: string } | { url: string };        // url: old pages only
type HeaderPicture = { picture: Picture | null; alt: string };

type TextBlock = Base & { align?: "center" | "end" } & (
  | { type: "paragraph"; content: Inline[]; hint?: string }
  | { type: "heading"; level: 1 | 2 | 3 | 4; content: Inline[]; hint?: string }
  | { type: "quote"; content: Inline[]; cite?: string; hint?: string }
  | { type: "list"; list: List }
  | { type: "code"; code: string; language?: string }
  | { type: "divider" });
type ImageBlock = Base & {
  type: "image"; picture: Picture | null; alt: string; caption?: string;
  width?: number; height?: number; wide?: true;             // the file's own size
};
type GadgetBlock = Base & {
  type: "gadget"; kind: string;
  name?: string; hideName?: true; height?: number; wide?: true;
  settings: Json;                                           // checked by the gadget
  pageFilters?: "none" | { except: string[] };              // absent: follows all
  ownFilters?: DataPageFilter[];                            // this block only
  onSelect?: { action: "none" | "filter" | "openDataPage"; targetId?: string };
};
type Container<Inside> = Base & {
  type: "container"; title?: string; maxWidth?: "narrow" | "normal" | "wide";
  surface: "none" | "subtle" | "card" | "info" | "warning" | "neutral";
  blocks: Inside[];
};
type UnknownBlock = { type: "unknown"; raw: Json };         // saved back as `raw`

type CellBlock = TextBlock | ImageBlock | GadgetBlock | UnknownBlock
  | Container<CellBlock>;                                   // no rows in columns
type Cell = { id: string; blocks: CellBlock[] };
type RowBlock = Base & {
  type: "row"; wide?: true; columns: Array<Cell & { width: number }>;
};                                                          // 2 or more, sum 1200
type CanvasBlock = Base & {
  type: "canvas"; height: number; wide?: true;              // x, width out of 1200
  items: Array<Cell & { x: number; y: number; width: number; height: number }>;
};
type Block = CellBlock | RowBlock | CanvasBlock | Container<Block>;

type DataPageFilter = {
  id: string; label: string; targets: FieldTarget[]; keepOutOfLinks?: true;
} & (
  | { mode: "select_single" | "select_multi"; options: string[]; defaults: string[] }
  | { mode: "contains"; default: string }
  | { mode: "date_range"; start?: string; end?: string });
type FieldLink = {
  id: string;
  fields: Array<FieldTarget & { ignoreEnding?: string }>;   // such as " County"
};
type DataPageDocument = {
  version: 1;
  header: {
    title: string; hideTitle?: true; subtitle?: string; author?: string;
    date?: string; cover?: HeaderPicture; logo?: HeaderPicture;
  };
  style: {
    width: "narrow" | "standard" | "full";
    theme: "default" | "ocean" | "forest" | "rose" | "amber" | "graphite";
    typography: "system" | "serif" | "mono";
  };
  filters: DataPageFilter[];
  fieldLinks: FieldLink[];
  blocks: Block[];
};
```

**Meaning**

- **Ids** last for a block's life. Comments, links and search point at them, so conversion keeps them.
- **Header parts:** absent means turned off. An empty string or `picture: null` means turned on and still to be filled.
- **`hint`** says what belongs in an empty text spot. It disappears once someone types, and readers never see it.
- **`wide`** gives a block directly on a narrow page the standard width. On other pages it does nothing.
- **Canvas order** in the list is stacking order. `x` is measured from the edge reading starts at, so it mirrors in Arabic.
- **`onSelect` absent** means filter this page.
- **No page type here.** It is a column. The editor keeps it with the page so that undo covers it.

**Reading a stored page** gives one of three results. Only the first can be edited.

| Result | When | What the app does |
| --- | --- | --- |
| `ready` | Valid. A block it does not know, or whose fields do not fit, is kept as `unknown`. So is a gadget whose kind or settings this version cannot read | Opens. Unknown blocks are locked, saved back untouched, and stop publishing |
| `newer` | A version this app does not have | Opens to read only, and offers a reload |
| `invalid` | Not a page, or two blocks share an id | Shows an error with the page's name. Never saves |

**Editor adapter.** `DataPageEditorAdapter.toEditor(document)` and `.fromEditor(json)` are the only code that knows both formats. Nothing may be lost between them, except that neighboring text with equal formatting is joined and formatting order is fixed. Opening a page changes nothing.

**Walking a page.** `DataPageDocument.getBlocks`, `getGadgetBlocks` and `getPictures` visit every block, including those in rows, containers and canvas areas. Publishing, search, chat and conversion use them. Nobody else walks the tree by hand.

## 8. Gadgets

A gadget has two halves that share a `kind`. Kinds stored on pages: `chart`, `number`, `map`, `dataset`, `case`, `case_type`, `data_page`. **A table is a chart shown as a table,** as it is today.

```ts
// shared: no React, usable on the server
type GadgetDescriptor<Settings> = {
  kind: string;
  settingsSchema: ZodType<Settings>;
  isReady: (settings: Settings) => boolean;                 // false: an empty spot
  getSources: (settings: Settings) =>
    { datasetIds: string[]; caseTypeIds: string[]; mapIds: string[] };
  getFilterFields: (settings: Settings) => FieldTarget[];   // a page filter can act on
  getSelectFields: (settings: Settings) => FieldTarget[];   // a click can choose
  getPublishNeeds: (settings: Settings) => PublishNeeds;    // columns, maps, or a refusal
  toPublished: (settings: Settings) => Settings;            // what visitors may read
};

// src: what people see
type GadgetView<Settings> = {
  kind: string; label: MessageDescriptor; icon: Icon;
  defaultSettings: Settings; defaultHeight: number; minHeight: number;
  Widget: ComponentType<{
    block: GadgetBlock; settings: Settings; data: GadgetDataSource;
    filters: AppliedFilter[]; mode: "edit" | "read" | "print";
    selection?: Selection; onSelect?: (selection: Selection | undefined) => void;
  }>;
  Settings: ComponentType<{ settings: Settings; onChange: (next: Settings) => void }>;
  getPrintImage?: (blockId: string) => Promise<Blob | undefined>;
};

type FilterTest = { in: string[] } | { contains: string } | { from?: string; to?: string };
type AppliedFilter = {
  filterId: string;      // the page filter's id, or "<source id>.<field>" for a click
  label: string; target: FieldTarget & { ignoreEnding?: string }; test: FilterTest;
};
type Selection = { target: FieldTarget; test: FilterTest; label: string };

type GadgetResult = (
  | { type: "rows"; rows: QueryResult }
  | { type: "map"; layers: MapSnapshotLayer[] }
) & { hidden?: Array<{ row: number; columnName?: string; reads: "fewer" | "hidden" }> };

// where a gadget's numbers come from: live, published, or our servers
type GadgetDataSource = {
  load: (block: GadgetBlock, filters: AppliedFilter[]) => Promise<
    | { status: "ready"; result: GadgetResult }
    | { status: "empty" }
    | { status: "paused"; result?: GadgetResult; reason: "limit" | "unavailable" }
    | { status: "unavailable"; reason: "deleted" | "restricted" | "failed" }>;
};
```

**Rules**

- A gadget never runs a query itself. It asks its `GadgetDataSource`, so the same widget works live, published and through the server.
- A gadget is selected and moved only by its grip or border. Typing, cutting and pasting never replace it, and a map can still be panned.
- Its DOM element outlives moves, undo and redo.
- `hidden` lists what a small-group rule removed. The value itself is null, so nothing can show it by mistake.
- Every widget handles: not set up, loading, no rows, cannot follow a filter, deleted, no access, and failed.
- Settings sit on the block, in plain words. SQL is available under "Advanced".

## 9. Filters, clicks and links

**One field, one chip.** What the page is showing lives in the bar under the title, whether it came from a filter or a click.

1. **Matching.** A filter reaches a gadget when one of its `targets` is a field of that gadget, directly or through a `FieldLink`.
2. **Source rows.** The filter applies to the dataset's rows before the chart counts or adds them. It is done on the parsed query. If the query cannot be parsed but returns the field as a column, its result is filtered, as today. Otherwise the gadget cannot follow.
3. **Never silent.** A gadget that cannot follow says "Not filtered by County", with the reason: no such field, turned off by the author, not linked yet, or only has totals. An embedded web page and a typed table from an old dashboard say it too, without a reason.
4. **Opting out.** A chart can ignore one page filter or all of them. Charts showing shares need this, because filtering rows changes what they are a share of.
5. **Clicks (M20).** A click chooses a value of one of the gadget's select fields. The clicked block keeps its data and highlights the choice. The others filter. Clicking a point in time chooses the whole period it stands for, such as that month. Clicking again, Escape, or the chip clears it. A click is never saved.
6. **Combining.** Choices on different fields add up. A new choice on the same field replaces the old one. Shift-click adds to it.
7. **Links between datasets (M24).** The author links fields once per page. Both must be text, both numbers, or both dates. Dates match by the chosen period, so "December" finds "12/2020". Text is compared without regard to case or outer spaces, and `ignoreEnding` removes an ending such as " County". The dialog shows how many values match before anyone links.
8. **In the address (M27).** `?f.<filterId>=<value>`, repeated for several values, and `<from>..<to>` for dates. A choice carried from another page uses `<source id>.<field>`, which the page matches to its own filter for that field. A filter the page cannot use changes nothing and is named on the page. A filter marked `keepOutOfLinks` is never written there. `?tile=<blockId>` keeps working.

## 10. Saving, publishing and reading

### Saving

- The page saves itself one second after the last change, and when the tab is hidden or closed. The page bar says "Saved", "Saving" or "Not saved yet".
- **Someone else saved first:** saving stops. The author chooses "Show their version" or "Keep mine as a copy". Nothing is merged and nothing is dropped.
- **No connection:** the page keeps trying while it is open, and warns before the tab closes.

### Publishing

```text
save draft, hold further saves
  → makePublishPlan(document, publish settings, columns that exist)
  → blockers? stop and name them     warnings? show them on the publish screen
  → claim the publish (as today)
  → upload data slices, map files, pictures
  → server answers only (M30): the service checks the claim, then writes the
    approved data, starting results and allowed queries
  → insert the publication row
  → switch snapshot_revision and name, clear the claim
  → delete the previous revision, resume saves
```

```ts
type PublishPlan = {
  document: DataPageDocument;   // empty spots, hints and private settings removed
  datasets: Array<{ datasetId: string; columns: string[] | "all";
    rowFilters: PublishSliceRowFilter[]; usedBy: string[] }>;
  caseTypes: Array<{ caseTypeId: string; fieldIds: string[]; usedBy: string[] }>;  // M25
  maps: Array<{ mapId: string; blockIds: string[] }>;
  pictures: string[];
  blockers: PublishBlocker[];
  warnings: PublishWarning[];
};
```

| Stops publishing | Warns |
| --- | --- |
| A block this version does not know | Empty spots left, with a link to the first |
| A column named in a restriction is missing | Columns held back that a chart uses, naming the chart |
| A dataset or map the publisher cannot open | A linked page that readers cannot open |
| A block that shows cases, when no field has been approved (M25) | Visitors can download the rows behind the charts. For data about people, send a PDF instead |
| | A chart that reads cases. Visitors cannot see it until M25, as today |
| | Publishing again replaces what is behind the same link |

- **Cases (M25).** Records about people are published only field by field. No field is approved at first. The file holds only approved fields, and only the cases the page can show. Each case gets a new random id in every publication, so its own id stays private unless that field is approved. Comments, activity and assigned people are never published. The screen says how many cases become public, with an example of each field.
- **"Update public page"** is the only way a published page changes. The page bar says when the draft is ahead of it, by comparing `draft_revision`.
- **The page ends with its publish date** and says that the numbers stay as they were that day.
- **If anything fails before the switch,** readers keep seeing the previous version, as today.

### Reading

- The reader draws from the format with no editor code. The editor and the reader share block components and styles, and one fixture page is compared in both.
- **Who sees what:** editors can preview the draft. Everyone else sees the publication. A page not yet converted is converted in memory, until M23 has run.
- **Phone:** one column. Rows stack column by column, numbers sit two by two, and canvas items stack from top to bottom, then from start to end. All widths look the same.
- **PDF:** the browser's own "Save as PDF" with a print layout. Text stays text. It works on a draft too, so that a report can be sent without publishing it.

## 11. Converting old dashboards

All 18 Puck blocks have a target. The old V0 to V5 upgrades run first, unchanged.

| Puck block | Becomes | What changes |
| --- | --- | --- |
| Heading, Paragraph, Quote, List, Code, Divider | The same text block | Left and right become start and end |
| Callout, Card, Section | Container | Section padding size |
| Columns, Grid | One row per grid row | Gaps and the width at which columns collapse |
| SidebarLayout | Row | The same, and phones show the start column first |
| DataViz | `chart`, named after its question | Nothing |
| Map | `map` | Nothing |
| Figure | Picture with its web address | Nothing |
| Embed, Table | `embed` and `static_table`, two extra gadget kinds that cannot be added new | They say when a filter in use does not reach them |
| Filter | A page filter | Its place on the page |

- **Page width:** 100% becomes Full. A width in pixels becomes the closest of the three.
- **Rows inside a column** become a stack.
- **Blocks hidden in unused column slots** are left out and reported.
- **A chart with a query but no question** is not drawn on an old dashboard. It becomes an empty spot in the same place, without its query, and is reported.
- **Numbers change only where the owner is told.** A filter that had no effect on a chart before is converted as turned off for that chart, which now says so. Charts that show a share of a filtered total will change, and the dry run lists them.
- **Two filters on one field** become one page filter: the first with a starting value, or the first when none has. A chart that followed only the other one keeps it as its own filter. The dry run names both and says which one stayed.
- **The dry run** reads a file the owner exports with a read-only query. For each page it reports block counts, everything lost or changed, and whether datasets, maps and filter fields match the old readers.

### Must keep working

| Today | Milestone |
| --- | --- |
| Links to a chart on a page (`?tile=`), and comments that mention one | M14, M18 |
| Save to dashboard from the Data Explorer, new or existing | M18 |
| Add map to dashboard | M18 |
| The chat adding a block, to an open or a closed page | M18 |
| Searching for pages and charts in the `@` menu | M18 |
| Plugin charts | M07 |
| Draft, workspace and public visibility, and the admin rule for public | M16 |
| Slugs, QR codes, `/d/...` and `/public/dashboards/...` links | M04, M16, M22 |
| Themes and typography | M13, M14 |
| Offline badges and opening without internet | M08, M15 |
| Undo and redo | M05 |
| The onboarding tour and usage events | M04, M19, M22 |

## 12. What visitors can filter

The publisher picks one answer per page.

| Answer | How it works | Visitors can download the data | When the data changes |
| --- | --- | --- | --- |
| Data on this page | Filters run in the visitor's browser | Yes | Publish again |
| Approved data, on our servers | Columns and rows are approved at publish and kept where visitors cannot read them | No | Publish again |
| Full data, on our servers | Results use all current rows | No | Refreshed every hour |

**The request.** `POST /v1/page-query`

```ts
type PageQueryRequest = {
  dataPageId: string; snapshotRevision: string; blockId: string;
  filters: Array<{ filterId: string; test: FilterTest }>;
};
type PageQueryResponse =
  | { status: "ready"; result: GadgetResult }
  | { status: "paused"; reason: "limit" | "unavailable" }
  | { status: "refused" };
```

- **Visitors never send SQL.** The service looks up the block's query, fields and allowed filters in `data_pages__publication_queries`, written at publish. Anything not listed is refused.
- **Every request checks that the page is still published** at that revision, and that the caller may open it. Unpublishing stops answers at once.
- **Two processes.** The outer one holds the keys and fetches files. The inner one runs the query with no keys, no network, outside access turned off and its settings locked.
- **Small groups.** With either server answer, groups under 5 are hidden unless the publisher changes it (2 to 99, or show all). What counts as the size is rows, or a column that already holds a count. Counts say "Fewer than 5", other values say "Hidden". Zero counts as fewer than 5. The publish screen says that one hidden group can sometimes be worked out from the total, and that filtering again and again can still single someone out.
- **Limits per visitor:** 60 requests a minute, 5 seconds and 5,000 rows each. Repeated requests are answered from a cache.
- **Plans:** paid plans only, with a monthly allowance per workspace. When it runs out, the page shows its published results and says filters are paused. Nobody is billed extra. The owner sets the allowance in M30, from the cost M29 measures.
- **Full data is not offered** for a dataset that exists only on the publisher's device, or for a linked dataset. The answer is turned off with the reason beside it. A column added after publishing stays private until the next publish.
- **Neither server answer is offered** for a page with blocks that show single records (`dataset`, `case`, `case_type`). Those blocks hand out rows by nature, so hiding small groups would mean nothing.
- **Maps.** With data on the page, point maps filter using locations that were already shifted, and area maps respond only to choices computed at publish. Otherwise they say "Not filtered". On our servers, both respond, with the same shifting and small-count rules as today.

## 13. When things go wrong

| Situation | What people see | What the system does |
| --- | --- | --- |
| Two people edit one page | "Someone else changed this page", with two choices | Refuses the second save |
| The browser goes offline while editing | "Not saved yet" | Retries, and warns before closing |
| The page comes from a newer app | It opens to read, with "Reload to edit" | Never saves |
| An old tab opens a page in the new format | "Reload to open this page" | Today's editor refuses it (from M08) |
| A restricted column was renamed | Publishing stops and names the column | Nothing is uploaded |
| Publishing fails halfway | "We couldn't publish. Readers still see the previous version" | Drops the half-finished files |
| A dataset was deleted, or access was taken away | The block says which, to authors. Readers see "Not available" | Other blocks carry on |
| A picture cannot be read | "Use a PNG, JPEG or WebP picture" | Nothing is stored |
| No rows match the filter | "Nothing for Alpine" and a way to clear it. While small groups are hidden, "Fewer than 5", because zero would give itself away | |
| The query service is down or the allowance is used up | Published results and "Filters are paused" | Tries again, or waits for next month |
| The database has been renamed under an open tab | "Avandar is being updated" | Retries every minute, 30 times, then offers a button (M02) |

## 14. The milestones in detail

Every milestone also passes the [shared checks](#15-how-we-know-it-works). "Take from the trial" means copy the named code, rename `Page*` to `DataPage*`, and finish it to the repository's rules.

### Wave 1

#### M01. Publishing keeps what the author chose

**After this:** publish restrictions are stored apart from the page and applied to every publish.

- **Includes:** the `data_pages__publish_settings` table with its access rules. Reading and writing it in the share dialog and in publishing. Moving settings already saved into it. The stops and warnings about columns in [section 10](#publishing).
- **Not included:** any new look for the share dialog. The visitor filtering choice, for which `settings` has a version number and room.
- **Owns:** `src/models/Dashboard/PublishSliceConfig`, `DashboardSliceBuilder`, `publishDashboard`, `dashboardPublishSnapshots`, `useDashboardPublishingControl`, one migration.
- **Done when:**
  - The published files hold exactly the approved columns and rows, for every query in the test set, on the first publish and on later ones.
  - Settings can be read and changed only by people who can edit the page.
  - Settings saved before the change are moved over. The owner gets a read-only report that covers every published page with restrictions.
- **Extra checks:** database tests as a visitor, a viewer, an editor and another workspace. An upgrade test on existing rows. `dashboard-workspace-publishing.spec.ts` and `dashboard-public-link-data.spec.ts`. The test cases come from the approved proposal.
- **Release:** P1, without waiting for anything else.

#### M02. The app waits out an update

**After this:** when the database has been renamed and the open app has not, people see "Avandar is being updated", and the app recovers by itself.

- **Includes:** recognizing that the main table is gone, in the signed-in app and on public pages. A full-screen message. Clearing the browser's saved copy of the app and reloading every minute, up to 30 times, then a "Try again" button.
- **Not included:** a general maintenance mode.
- **Owns:** `src/lib/offline/registerOfflineServiceWorker`, `src/components/AppErrorBoundary`.
- **Done when:** in a built app with its offline copy installed, taking the table away shows the message. Putting back a newer app brings the person to it without a manual reload. An ordinary network error does not show the message.
- **Extra checks:** a browser test against a production build with a service worker, not only unit tests. An earlier attempt failed exactly there.
- **Release:** P1. The 14-day wait starts when it is live.

#### M03. The page format

**After this:** `DataPageDocument` exists as in [section 7](#7-the-page-format), with its validator and the functions that walk a page.

- **Includes:** every type in section 7. Reading with its three results. Unknown blocks kept as found. `DataPageFilter` and `FieldLink`. An empty page. One large fixture page that uses every block, for later milestones.
- **Not included:** anything on screen, gadget settings, conversion.
- **Owns:** `shared/models/DataPage/DataPageDocument/`. Take from the trial: `shared/models/PageDocument/`.
- **Done when:** thousands of random valid pages come back identical after storing. Widths that do not add up and rows inside columns turn that block into an unknown one. Two blocks with one id make the page invalid. An unknown block, and an unknown field in a known block, come back untouched. It runs in the browser, in Node and in an edge function.

### Wave 2

#### M04. The rename to data pages

**After this:** code, database, edge functions and published files say data page. People see no difference.

- **Includes:** everything in the [rename reference](2026-12-25-data-pages-rename-reference.md). A script for the mechanical part, kept in the repository until P2. One migration. The `ava data-pages copy-files` command, with a dry run, a reverse direction and a clean-up mode. The tested way back. The step-by-step production runbook.
- **Not included:** any word people read, any address, and the chat tool's name. Those are M22.
- **Owns:** every file whose path or content says "dashboard", until it merges. No other milestone in wave 1 or 2 edits those files, except M01, which it builds on.
- **Done when:**
  - Generating a migration afterwards gives an empty one, so nothing was dropped and recreated.
  - Rows, ids, owners, visibility, shares, limits, mentions, pending invites and onboarding progress are the same before and after. No comment looks edited.
  - No function in the database still contains the old name, apart from a short written list, and each rewritten function has been called once.
  - Every published page in the test set opens from the new folder, for a visitor and for a member. Old copies cannot be opened.
  - Going back restores all of it.
  - Running the script twice changes nothing the second time.
- **Extra checks:** the upgrade test and rehearsal listed in the reference. Every spec whose name mentions dashboards, one at a time.
- **Release:** P2. It merges only when that window is about to open.

#### M05. Type on a page (Design)

**After this:** a page you can type on, on a development-only address, saved in the browser.

- **Includes:** all text blocks. A formatting toolbar on selected text, and the usual shortcuts. `/` and the add buttons. Undo and redo. Pasting text from Word, Google Docs and web pages. The adapter. The lasting host for gadgets, with one sample gadget used only by tests. Grip-only selection. Locked blocks. The page shell from rule 3 in [section 4](#rules-that-keep-parallel-milestones-apart).
- **Not included:** columns, resizing, real gadgets, saving to the server.
- **Owns:** `src/views/DataPageView/document`, `editor`, `widgets` and the page shell. Take from the trial: the same folders, without the layout parts and `RowTemplates`, which are for M06 and M09.
- **Storage interface:** `DataPageStore = { load(): Promise<ReadResult & { revision: number }>; save(document, revision): Promise<{ status: "saved"; revision: number } | { status: "stale" } | { status: "failed" }> }`. M08 supplies the real one.
- **Done when:**
  - A new page opens with the cursor in the title. Someone types a heading, two paragraphs and a list, adds a block with `/`, and pastes a section from Word, without opening a form. The same works with only a keyboard, and on an Arabic page.
  - Opening and saving any fixture page changes nothing in it, before and after random edits.
  - Typing, cutting, pasting and input methods never remove a selected gadget. Moving one and undoing keeps its state.
  - Typing does not redraw gadgets.
  - Splitting or pasting a block never leaves two blocks with one id.

### Wave 3

#### M06. Side by side and resizing (Design)

**After this:** blocks can be placed side by side and sized by hand.

- **Includes:** dropping beside, above, below and between, with a line that shows where. Columns that hold stacks. Dragging gaps, with stops at quarters and thirds. Heights and space above a block. "Make equal". Containers, including adding a callout. The block menu: move up or down, put beside, set width and height, duplicate, delete. Keyboard moves with announcements. Mirroring in Arabic.
- **Not included:** snapping to other rows, canvas areas, row templates.
- **Owns:** `src/views/DataPageView/layout`, block handles, block menu, row, column and container views. Take from the trial: the same.
- **Done when:** a tall block beside two stacked ones, a two by two, and four in a row can each be built by mouse, and again using only the keyboard. One undo reverses one drop. Taking the last block out of a column removes the column. A moved gadget keeps its state.

#### M07. Gadgets on real data (Design)

**After this:** charts, tables, headline numbers and maps from the workspace work as blocks.

- **Includes:** the contract in [section 8](#8-gadgets). `chart` with every current type, including tables and plugin charts. `number` with a label and a unit. `map` showing a saved map, with its opening view. Settings on the block in plain words, a question in natural language, and SQL under "Advanced". The live data source. Every state in section 8.
- **Not included:** filters, clicks, publishing hooks beyond their declared types.
- **Owns:** `shared/models/DataPage/gadgets`, `src/views/DataPageView/gadgets`, the gadget frame and toolbar. It reuses the chart building code behind today's DataViz block, and moves shared parts out of the Puck folders. Take from the trial: the contract and gadget frames, not the sample data.
- **Done when:** every chart type in `dataviz-pblock-visualizations.spec.ts` can be made on a page and shows the same numbers as today's dashboard. A chart is set up without typing a column name or SQL. A deleted dataset and a map without access each show their state. Adding a gadget needs only its own files and one line in the list.

#### M08. Pages are saved in the workspace (Design)

**After this:** pages are saved in the workspace and open from the list, for people with the flag on.

- **Includes:** `data_pages__drafts` and the two functions in [section 6](#6-stored-data). Saving by itself. The conflict choice. Creating and opening pages in the new editor behind `enable-data-pages`. Read-only opening for newer pages. Today's editor and viewer saying "Reload to open this page" for a page in the new format, with or without the flag. Today's viewer treats an empty `config` as the new format. Desktop sync of drafts.
- **Not included:** converting old dashboards. Publishing.
- **Owns:** `src/clients/dataPages/drafts`, the edit route, the create action, the page bar's save status.
- **Done when:** two browsers editing one page can never overwrite each other, and both versions survive. A viewer, a visitor and another workspace cannot read a draft in any way. Turning the flag off leaves today's product unchanged. A saved page opens on the desktop app without internet.

### Wave 4

#### M09. Canvas area, snapping, row templates

**After this:** things can be placed freely, and rows line up with each other.

- **Includes:** the canvas area: move, resize, overlap, order, nudge with arrow keys, undo shared with the page, mirroring, and stacking when narrow. Snapping gaps to the edges of nearby rows, with Alt to turn it off. Four row templates, as in the trial: two equal columns, two thirds and one third, four numbers, a map and two charts.
- **Not included:** canvas areas inside columns.
- **Owns:** canvas views and geometry, snap targets, `RowTemplates`. Take from the trial: the same.
- **Done when:** a canvas page survives saving exactly. Two canvas items can be overlapped, resized and undone. A gap dragged near an edge in the row above or below stops exactly on it, and does not with Alt held. Each row template arrives with its spots ready to fill. Every canvas action works without a mouse.

#### M10. Page filters (Design)

**After this:** a filter changes every block that has the field, and the others say they did not change.

- **Includes:** the filter bar. Adding a filter by choosing a field, with its values listed from the data. One value, several, text, and date range. Reset. Source-row filtering. Turning filters off per block. Filters for one block only. The "Not filtered by" line with its reason. A note that filters set while editing are what readers start with. The list of columns that filters need, for M16.
- **Not included:** clicks, links between datasets, maps. Maps say "Not filtered" for now.
- **Owns:** `shared/models/DataPage/filters`, the filter bar, the filter line in the gadget frame.
- **Done when:** a county filter changes "cases by month". A chart showing shares can opt out. Results match hand-written queries for grouping, joins, subqueries and shared table expressions. A query that cannot be parsed follows rule 2 of [section 9](#9-filters-clicks-and-links). The filter code runs in Node without a browser.

#### M11. Pictures (Design)

**After this:** a page can have pictures from a file, a cover and a logo.

- **Includes:** the `data-page-pictures` bucket and its rules. Adding by button, drop and paste. Making pictures smaller (2,000 pixels on the longest side) and removing hidden details, in the browser, before upload. A description for every picture. The picture block, cover and logo. Deleting files with their page and workspace. The published picture path in the storage rules, ready for M16.
- **Not included:** cropping, a library, uploading without internet. Offline, a picture shows its description.
- **Owns:** `src/clients/dataPages/pictures`, the picture block, cover and logo parts of the header, one storage migration.
- **Done when:** a phone photo carries no location once stored. Only editors of the page can fetch its draft pictures. PNG, JPEG and WebP work, and anything else gets a clear message. Replaced pictures are cleaned up, and undo right after replacing still shows the old one.

### Wave 5

#### M12. Converting old dashboards: dry run

**After this:** any saved dashboard can be turned into a page, and the owner can see what would change before anything does.

- **Includes:** the mapping in [section 11](#11-converting-old-dashboards). The `embed` and `static_table` kinds. A report per page. `ava data-pages convert --dry-run --from-file <export>`, and the read-only query that makes the export. The command starts a script in the repository that loads the app's converter, because the packaged CLI cannot contain it.
- **Not included:** opening old pages in the editor (M19), and saving anything (M23).
- **Owns:** `src/views/DataPageView/conversion`, one command.
- **Done when:** a fixture for each of the 18 blocks and each old version converts, stores and reads back. Datasets, maps and chart ids match what the old readers find. Rows inside columns, hidden slots and changed widths are reported. Running it changes no data.
- **For the owner:** run the export and dry run on production data (read only) any time after this. The report is needed for P4.

#### M13. Page setup, templates and page type (Design)

**After this:** a new page offers five templates, and any page can change its width.

- **Includes:** Page setup: three widths, theme, typography, and which header parts are on. "Wider than the text". The template choice under a new page. The five templates in the interaction design, with spots to fill. The `page_type` column. One undo that removes a template and sets the type back to Blank.
- **Not included:** saving your own template.
- **Owns:** page setup, template definitions, the new-page chooser, one migration.
- **Done when:** each template gives the width, header and blocks in the interaction design, and one undo removes it. Typing makes the choices disappear. A title typed first survives picking a template. Lines of text stay readable at every width. Template headings and hints exist in all 8 languages. Existing pages and old tabs keep working with the new column.

### Wave 6

#### M14. Reader and phone (Design)

**After this:** a page can be read without the editor, on a computer or a phone.

- **Includes:** the reader for every block. "Reader" and "Phone" views in the editor. Light and gray boxes (AVA-1036). Starting filters that a reader can change. Leaving out empty spots, and headings with nothing under them. Links to one chart, with highlighting.
- **Not included:** published data, PDF.
- **Owns:** `src/views/DataPageView/reader`.
- **Done when:** the fixture page looks the same in the editor and the reader, compared by screenshot at three widths and in Arabic. The reader's code contains neither Tiptap nor Puck. At 375 pixels nothing scrolls sideways and numbers sit two by two.

#### M15. The list of pages (Design)

**After this:** people can find, sort and copy pages.

- **Includes:** the type shown on each page, filtering by type, and changing it. "Make a copy", which makes a private draft of the same type, with its own pictures. "Last edited" taken from the draft or the row, whichever is later. Offline badges that count datasets, maps and pictures in both formats.
- **Not included:** folders, moving pages between workspaces.
- **Owns:** `DataPageListView`.
- **Done when:** deleting an original leaves its copy whole. A page changed from Donor report to Article keeps everything on it. Someone who can only view cannot copy or change a type.
- **Design:** nothing for this exists in the prototype beyond the copy action. It starts from a new design.

### Wave 7

#### M16. Publish and update (Design)

**After this:** pages can be published to the workspace or the public, and readers see changes only after "Update public page".

- **Includes:** `makePublishPlan`. The publications table. Publishing data, maps and pictures through the contract. The publish screen: columns visitors can see, columns that stay private, restrictions, warnings, spots left. The published data source. Members who cannot edit open the published version. The publish date at the end of the page. The page's title in the browser tab. "Draft is ahead of the public page". Unpublish and delete.
- **Not included:** the three visitor filtering answers, small groups.
- **Owns:** `shared/models/DataPage/publishing`, `src/clients/dataPages/publishing`, the share dialog for new pages, one migration.
- **Done when:**
  - Editing a published page changes nothing for readers, checked with direct requests as a visitor for the row, the document and every file.
  - Everything in the "stops" and "warns" lists of [section 10](#publishing) behaves as written.
  - A filter's columns are published, and listed.
  - Interrupting a publish at each step leaves the previous version readable.
  - A picture removed from the page is gone from the public files after the next update.
  - The free plan still allows one shared or public page, whatever its type.

### Wave 8

#### M17. Save as PDF (Design)

**After this:** a page can be saved as a clean PDF.

- **Includes:** a "Save as PDF" button beside "Publish" and on the published page. It prints what is on screen, with the current filters. A print layout. Breaks between blocks, never through a chart. Headings kept with what follows. Upright for narrow and standard pages, sideways for full. Filters written as words. The publish date at the end, or "Draft" and the date it was saved. Print images for maps. Tables print every row up to 1,000 and say when they stop. Removal of the old PDF code.
- **Not included:** drawing on the page, page numbers in Safari and Firefox.
- **Done when:** the donor report and a full-width dashboard print correctly from Chrome, Safari and Firefox on Letter and A4. Text can be selected in all 8 languages. A live map is not blank.

#### M18. Save, map, chat and search work with pages

**After this:** everything that adds to or points at a dashboard works with pages in either format.

- **Includes:** save from the Data Explorer. Add map. The chat adding a block, into an open editor or a closed page, with the same check for changes in between. The assistant reading what is on a page. Search for pages and charts, reading drafts for editors and publications for everyone else. Mentions and links to charts.
- **Not included:** new wording. That is M22.
- **Owns:** `src/clients/dataPages/agentDataPages`, the Data Explorer and map dialogs, the chat's page reading, `rpc_gadgets__search`.
- **Done when:** the specs `save-to-dashboard*`, `dashboard-map-block`, `dashboard-chat-block`, `agent-dashboard-block` and `case-gadgets` pass for an old dashboard and for a new page. A viewer's search never shows a chart that exists only in a draft.

**Stop point S1 follows.**

### Wave 9

#### M19. Everyone moves to the new editor (Design)

**After this:** the new editor is the editor, for everyone.

- **Includes:** old dashboards converted when opened, and saved in the new format on the first edit. A short notice on converted pages, with the original beside it to compare. The reader converting old published pages in memory. Removal of the flag. The onboarding tour on the new editor.
- **Not included:** converting pages nobody opens (M23). Deleting Puck (M26).
- **Owns:** page loaders and routes, the comparison view, all remaining dashboard specs.
- **Done when:**
  - Every [must keep working](#must-keep-working) row whose milestones are M19 or earlier passes.
  - An old dashboard that nobody edits looks the same to readers, with the same numbers, except for charts the dry run listed.
  - Converting a published page does not change what visitors see until someone updates it.
  - The previous website still opens every page that was not edited since.
- **Release:** P4, in the same release as M22.

#### M20. Click to filter (Design)

**After this:** clicking a bar, slice, point or row filters the other blocks that use the same dataset.

- **Includes:** clicks and highlights on every chart type and on tables. The "When clicked" setting: filter this page, or do nothing. Chips for choices. Clearing. Two clicks while editing, one while reading. Keyboard: Tab to a chart, arrows between marks, Enter to choose, Escape to clear, each announced.
- **Not included:** other datasets, maps, opening pages.
- **Owns:** `src/lib/ui/viz` click events, selection state, the chip behavior in the filter bar.
- **Done when:** the clicked chart keeps all its data and highlights the choice. Clicking a month filters the others to that month. A published page behaves the same as the draft. Nothing about a click is saved. Fields that clicks need are published and listed.

#### M21. Linked page card and copy block (Design)

**After this:** a page can lead to another, and a block can be copied to another page.

- **Includes:** the `data_page` gadget, stored as an id only. A lookup that works for visitors. A warning at publish when readers could not open the linked page. "Copy block", pasted on any page in the workspace with a new id.
- **Not included:** carrying filters. A chart that stays in step with another page.
- **Done when:** a visitor sees a linked page's title only if they may open that page. A private title never appears in the published document, the page source or a request. A copied chart works on another page, and changing it leaves the first one alone.

### Wave 10

#### M22. "Dashboards" becomes "Pages"

**After this:** people see "Pages" everywhere. "Dashboard" is the name of one template.

- **Includes:** 119 messages and the text outside the translation files, listed in the [rename reference](2026-12-25-data-pages-rename-reference.md#words-people-see). Error messages rewritten, not swapped. `/dashboards` becomes `/pages`, and the old address keeps working with everything after it. The assistant saying "page", as a new prompt version. The "up to 5 dashboards" line and its unused limit removed. Living docs.
- **Not included:** the marketing site, help pages and plan descriptions at the billing provider. The owner changes those on the day of P4, from a list this milestone delivers.
- **Done when:** a test fails if an English message says "dashboard" outside the allowed list. The chat evaluation does as well as before on its dashboard questions, and passes the added ones that say "page". The assistant knows which page is open at the new address. Printed QR links open.
- **Release:** P4, with M19.

#### M23. Convert the remaining pages

**After this:** the owner can move every page nobody has opened to the new format, with one command.

- **Includes:** `ava data-pages convert` without `--dry-run`, with a limit and a read-only check that counts what is left. For each old page it writes the draft and `original_config`. For each published page that has no publication row, it also writes that row for the current revision, from the same content visitors see now, and empties `config`.
- **Not included:** publishing again. The published files stay as they are.
- **Owns:** one command, and the writing half of `conversion`.
- **Done when:** running it twice changes nothing the second time. A page someone is editing or publishing at that moment is skipped and reported. Visitors see the same page before and after, and can no longer read the old `config`. The check finds nothing left on the test set.
- **For the owner:** run it on staging, then on production, with a dry run first. P5 waits for both.

#### M24. Clicks across datasets and live maps (Design)

**After this:** clicks and filters reach other datasets and live maps.

- **Includes:** "Same thing, different name?": linking fields once per page, with evidence and suggestions that wait for a click. Filters and clicks passing through links. Live maps filtering their layers, and sending clicks on places and points.
- **Not included:** published maps. Links suggested for the whole workspace.
- **Owns:** field links, the link dialog, map layer filters in `MapViewer`.
- **Done when:** clicking Los Angeles filters a dataset that writes "Los Angeles County", after linking and not before. The dialog shows how many values match and which do not. A block whose dataset is not linked says so, and offers authors the fix.

#### M25. More gadgets (Design)

**After this:** rows of a dataset, a case, and a list of cases can be placed on a page.

- **Includes:**
  - `dataset`: rows with chosen fields. `case`: one case, or the one chosen on the page. `case_type`: a list with one row per case. For members, a click can open the case in the app. Each follows page filters where it can.
  - Publishing cases, by the rule in [section 10](#publishing): approving fields on the publish screen, the published file, and reading it on public pages. Charts that read cases work there too.
- **Not included:** editing cases on a page. Opening another public page for a chosen case: on public pages, that choice never goes into an address.
- **Owns:** three descriptors and views, the case part of the publish screen and of `makePublishPlan`, one storage migration.
- **Done when:**
  - A member adds each of the three from `/` and sees their data. A `case` block follows the case chosen on the page.
  - A member who cannot read a dataset behind a case type sees "Not available" and gets no data in any request.
  - A visitor's requests contain no field, case or id that was not approved, checked in the files and not only on the screen. A field added to the case type later stays private.
  - Unpublishing removes the case file.
  - A dataset block publishes only its chosen fields.
  - [gadgets.md](../architecture/gadgets.md) describes gadgets on pages.

### Wave 11

#### M26. Remove Puck

**After this:** the old editor, its upgrades and its dependency are gone.

- **Includes:** deleting the Puck folders, their upgrades, the converter, its commands and the comparison view. No code reads or writes `config` any more. New pages without a type become `blank`. An architecture page for data pages.
- **Not included:** deleting `original_config`. It stays as the last copy of old pages until the owner decides. Dropping the unused `config` column, which open tabs still expect (M32).
- **Done when:** nothing imports `@puckeditor/core`. Every spec passes. The public reader's code got smaller.
- **Release:** P5. It may be built and reviewed earlier, and merges only after the owner's conversion run.

#### M27. Links that carry the filter (Design)

**After this:** clicking "Kern" can open "County detail" already filtered to Kern.

- **Includes:** the "Open another page" choice under "When clicked". Filters in the address. Matching fields on the other page, directly or through its links. A way back to the same place with the same choices. Keeping a filter out of links.
- **Done when:** the browser's Back button returns to the same scroll position and choices. Signing in on the way keeps the filter. A choice reaches a page whose filter for that field has another id. A filter kept out of links never appears in an address, a referrer or usage events. A filter the other page cannot use is said on that page.

#### M28. Public maps follow filters (Design)

**After this:** maps on published pages follow filters and clicks, using data on the page.

- **Includes:** point maps filtering shifted locations. Area maps answering the choices computed at publish, up to a limit that the publish screen explains.
- **Not included:** any answer from our servers.
- **Done when:** no published file holds an unshifted location, a hidden property, or rows behind an area map that only shows totals. Choices beyond the limit say "Not filtered".

#### M29. The server for visitor filters

**After this:** a service can answer an approved question about a published page, and refuses everything else.

- **Includes:** a new app in `apps/`. The request in [section 12](#12-what-visitors-can-filter). A second one for publishing, which checks the publish claim and writes `data_pages__publication_queries`. The two-process design. Limits and caching. Health checks and logs without data in them. A deployment runbook for the owner. A short report with measured cost per thousand answers, answer times, and whether map queries work with outside access turned off.
- **Not included:** anything a visitor or publisher can see.
- **Done when:** attempts to read other files, other pages, unlisted blocks, unlisted filters, and to change settings are refused by tests. Unpublishing stops answers within one request. The inner process has no keys in its environment. The service runs locally with one command.
- **For the owner (S2):** create the hosted app from the runbook, read the measured cost, and set the allowance. If maps do not work with outside access off, M31 is reconsidered before run 3 starts.

**Stop point S2 follows.**

### Wave 12

#### M30. Approved data on our servers (Design)

**After this:** a publisher on a paid plan can let visitors filter charts, numbers and tables without handing out the data.

- **Includes:** the choice on the publish screen, with what each answer means. The `published-server` bucket. The server data source. Stored starting results, shown before anyone filters and while filters are paused. Small groups. The monthly allowance, where a publisher sees what is left, and the plan check.
- **Not included:** maps, which say "Not filtered" with this answer until M31. Full data.
- **Done when:** nothing a visitor can request contains a row or a query. A group under the limit is never visible in a number, a label, a tooltip, a chart's shape or its order. Stopping the service leaves a readable page that says filters are paused. The free plan cannot turn it on by any route. Reaching the allowance never creates a charge.

### Wave 13

#### M31. Maps on our servers (Design)

**After this:** maps respond with approved data too.

- **Includes:** moving map query code out of the browser app so that both can use it. Drawing filtered layers on the server, with today's shifting and small-count rules.
- **Done when:** the same map and filter give the same layers live and from the server. The secret used for shifting never leaves the server. The existing map privacy tests pass against server answers.

### Wave 14

#### M32. Full data, refreshed hourly (Design)

**After this:** charts, tables, numbers and maps on a published page can use all current rows.

- **Includes:** a private copy per dataset, refreshed every hour by a job in `apps/job-server`, for uploads that are synced, Google Sheets, connected databases and open data. The checks: Pages admin, and edit access to each dataset. Showing when the data was last refreshed. A line beside the answer: "The numbers will change every hour. For a report you send, pick another answer." Turning the answer off, with a reason, where it is not possible.
- **Not included:** linked datasets, and datasets that exist only on a device.
- **Done when:** a changed sheet shows on the page within the hour. A failed refresh keeps the last good copy, says how old it is, and tells the author. A visitor's click never reaches a customer's database. Taking away the publisher's access to a dataset stops its refresh. A new column stays private.
- **Closing the project:** drops the unused `config` column, and moves this spec and its companions to the archive.

## 15. How we know it works

### Shared checks, for every milestone

- Tests written first. `pnpm type-check`, `pnpm lint:ts:fix-changed`, `pnpm lint:css`, `pnpm i18n:check`, and the unit suites it touches.
- **Database changes:** `pnpm test:db` on an isolated database. Access tests as a visitor, a viewer, an editor, an admin and another workspace. The generated migration is empty afterwards. Desktop SQL is regenerated.
- **Screens:** one end-to-end spec per new flow, run one at a time. Checked in Chromium, Firefox and WebKit, by keyboard only, in Arabic, and at 375 pixels where readers go. Checked against the interaction design.
- **Stacked pull requests:** the checks that normally run for `develop` are run on the branch and named in the report.
- **End-to-end tests are turned off in the release workflows,** so passing CI does not prove a flow works.

### The whole product

Checked on the combined result, through the real app.

1. Someone who has never seen it makes a donor report from the template, publishes it and sends the PDF without help.
2. A page with a paragraph, four numbers, a tall map beside two charts and a filter can be built by mouse, and again by keyboard only.
3. Every old dashboard opens as a page with the same numbers, except for charts the dry run listed. Its original is kept.
4. No restriction is ever lost, and nothing public changes without "Update public page".
5. A visitor cannot read a draft, a private title, a held-back column, a case field nobody approved, or an old version of a page.
6. A filter either changes a block or the block says why not. The same holds for clicks. A visitor can filter a chart and a map under each of the three answers.
7. The same page shows the same numbers in the editor, in the reader, published, and from our servers.
8. A public page loads neither Tiptap nor Puck.
9. Two people cannot overwrite each other's work.
10. Links in comments, printed QR codes and copied addresses still open.
11. Nothing in the database, code or storage says "dashboard", except the template, permanent redirects and a short written list.
12. Unpublishing stops public access and server answers at once.
13. Pages open on the desktop app and without internet wherever dashboards do today.

### Test access

No values belong in this file.

| Milestones | Need |
| --- | --- |
| M01, M04, M08, M11, M13, M16, M18, M22, M23, M25, M26, M29 to M32 | An isolated local database: `ava supabase switch`. The seed user in `seed/SeedData.ts` |
| M07, M18, M22 | A model key in the local environment, for questions in natural language and the chat evaluation (`OPEN_ROUTER_API_KEY`) |
| M04 | Staging, by the owner, for the rehearsal |
| M08, M15 | The desktop build, run locally |
| M16, M30 | A free and a paid test workspace. The billing provider's test mode |
| M29 to M32 | Docker locally. A test app at the hosting provider, created by the owner |
| M32 | A test Google Sheet and a test Postgres, as in the live connector specs |

## 16. Where each part of the proposal went

| Proposal | Milestones |
| --- | --- |
| Phase 1, trial | Built, not tested with people. In M06, M09 and M10 the page is tried from the point of view of a non-technical person, and S1 is the first test with people. Its code is taken in M03, M05 to M07 and M09 |
| Phase 2: publishing fixes | M01, M16 |
| Phase 2: rename in code, database and files | M02, M04 |
| Phase 2: page format, adapter, conversion dry run | M03, M05, M12 |
| Phase 2: gadget contract | M07 |
| Phase 2: draft and publish, safe saving | M08, M16 |
| Phase 2: groundwork for clicks and visitor filtering | M03, M07, M10, M16 |
| Phase 3: text, `/`, rows, resizing | M05, M06 |
| Phase 3: snapping, row templates, canvas area | M09 |
| Phase 3: the four gadgets, filters on source rows | M07, M10 |
| Phase 2 and 3: pictures. Phase 3: page templates, type, widths | M11, M13 |
| Phase 4: reader, phone, PDF, make a copy | M14, M15, M17 |
| Phase 4: save to page, add map, chat, search | M18 |
| Phase 4: conversion on opening. Phase 5: converting the rest | M19, M23 |
| Phase 4: "Pages" for people, address, assistant, plan line | M22 |
| Phase 5: remove Puck | M26 |
| Phase 5: clicking to filter, both levels | M20, M24 |
| Phase 5: linked pages, both levels | M21, M27 |
| Phase 5: more gadgets | M25, with cases on public pages (J2) |
| Phase 6: the three answers, each with maps | M28 to M32 |

## 17. Decisions

### Open

None.

### Made by the owner

Reasons are given only where the owner stated them.

| ID and scope | Question and options | Recommended and why | User chose | Rejected alternatives | Followed? | Rationale and impact |
| --- | --- | --- | --- | --- | --- | --- |
| A1, canvas | First release or later? | Later. A second layout system | First release | Later | No | The vision is a page and a canvas combined. M09 |
| A2, direction | Try Tiptap, or upgrade Puck? | Try it. Puck cannot reach the vision | Try it | Upgrade Puck | Yes | Unstated |
| A3, publishing fixes | Now, or with the rebuild? | Now | With the rebuild | Now | No | Unstated. M01 is first and released at once |
| B1, clicks | All datasets and live maps, same dataset, or none? | Same dataset | All datasets and live maps | Same dataset, none | No | "The most complete version". M20, M24 |
| B2, linked pages | Card then context, card only, or none? | Card then context | Card then context | Card only, none | Yes | Unstated. M21, M27 |
| B3, trial | Restart on the new format, or wait? | Restart | Restart | Wait | Yes | Unstated |
| C1, format | Our own, or Tiptap's? | Tiptap's. Less code | Our own | Tiptap's | No | Easier to leave Puck now, and any editor later. M03 |
| C2, rows | Snapping and row templates, or leave out? | Leave out | Include | Leave out | No | Unstated. M09 |
| D1, visitors | Three answers after phase 5, in phase 5, or never? | After phase 5 | After phase 5 | In phase 5, never | Yes | The publisher chooses what a page answers with. M28 to M32 |
| E1, full data | Current, or fixed at publish? | Current, refreshed hourly | Current | Fixed | Yes | Unstated. M32 |
| E2, small groups | Hide by default, or always show? | Hide under 5, can be changed | Hide, can be changed | Always show | Yes | Unstated. M30 |
| E3, plans | Paid only, or everyone? | Paid, with a cap, never billed extra | Paid, with a cap | Everyone | Yes | Unstated. M30 |
| F1, rename depth | Code and database, or words and addresses only? | Words and addresses. Little gain for the risk | Code and database, as data pages | Words and addresses | No | "Page" alone is too broad. A dashboard is a type of data page. M04 |
| F2, timing of words | With the new editor, or now? | With the new editor | With the new editor | Now | Yes | Unstated. M22 |
| F3, free plan | Count every page, exempt templates, or raise the limit? | Every page | Every page | Exempt, raise | Yes | Unstated. M16 |
| F4, "up to 5" line | Remove or enforce? | Remove | Remove | Enforce | Yes | Unstated. M22 |
| G1, how | One release with an interruption, or four without? | One. Far less code | One | Four | Yes | Unstated. P2 |
| G2, files | Move to `data-pages/`, or keep the folder? | Keep. Less risk | Move | Keep | No | Names should match. The hyphen follows the repo's habit. M04 |
| G3, menu | "Pages" or "Data Pages"? | Pages | Pages | Data Pages | Yes | "Data pages" is internal |
| G4, type | Store a type, or nothing? | Store it | Store it | Nothing | Yes | Blank is a template too. M13 |
| H1, old files | Keep one week or one month? | One week | One week | One month | Yes | Unstated. P2 |
| H2, type later | Can change, or fixed? | Can change | Can change | Fixed | Yes | Unstated. M15 |
| J1, pauses, 2026-12-26 | Twice (S1 and S2), once at S1, also before M01, or never? | Twice. S1 is the last point before people are moved. At S2 only the owner can create the server and set its limit | Twice | Once, before M01, never | Yes | Unstated. Three runs, each planned after the pause before it |
| J2, cases on public pages, 2026-12-26 | Members only, or allowed with approved fields? | Members only at first. Cases are records about people | Allowed | Members only | No | Unstated. M25 grows, and nothing is public until each field is approved |
| Q1, early trial, 2026-12-26 | Five people try the trial branch during waves 1 and 2, or skip it? | Not asked | Skip, and try M06, M09 and M10 from the point of view of a non-technical person instead | Testing with people before those milestones | Not applicable | The owner cannot run a test with people before then. S1 is unchanged |
| I1, delivery, 2026-12-25 | One pull request per milestone, through `/software-factory` | Not asked | As stated | None | Not applicable | Stated in the request for this spec |

### Made while writing this spec

These fill gaps the proposal left open. They stand unless the owner objects.

| Topic | Choice | Reason |
| --- | --- | --- |
| Rows inside a container inside a column | Not allowed. Conversion stacks them | Keeps "no rows inside rows" true |
| Where the published page is stored | A table, not a file | Search needs to read it |
| Table gadget | A chart shown as a table | As today, so switching between them is one choice |
| Saving | By itself, without a button | Drafts are private now, so it is safe |
| Two editors at once | The second is stopped and can keep a copy | Merging would need a different system |
| Filters that did nothing before | Converted as turned off, and labeled | Published numbers must not change on their own |
| Matching "Los Angeles" with "Los Angeles County" | An ending to ignore, chosen by the author | Simple, visible, and works on the server |
| Published pages still on Puck | Saving one changes the public page at once until it is converted | Fixing it twice is not worth it. M19 ends it |
| Title of a published page | Changes for readers only when the page is updated | Everything else works that way |
| Case fields on public pages | None approved at first, and a new random id per publication | A case type can hold names and patient numbers |
| Pages that show single records | Only "Data on this page" | Hiding small groups cannot protect a list of rows |
| The answer chosen at first on paid plans | "Approved data" | As in the prototype. It never hands out the file, but it uses the allowance |
| Passing S1 | Four of five people finish the page and the report | "Without help" needed a number |

### Made for the owner, not by them

These choices were made on the owner's behalf while the milestones were planned and built, so that work could go on. The owner did not make them and has not confirmed them. Only those that change this spec or reach several milestones are listed. The others are in each milestone's walkthrough under `docs/code-walkthroughs/`.

| ID, date and scope | Question and options | Recommended and why | Chosen for the owner | Rejected, and why | Followed? | Impact, and how to reverse |
| --- | --- | --- | --- | --- | --- | --- |
| PX1, 2026-12-26, two people on one page | What happens to the author's version after "Show their version"? Kept in memory, saved as a page every time, or dropped after a confirmation? | Kept in memory until the page is closed. Nothing is lost and the list stays short | Kept in memory with "Keep mine as a copy". Closing or leaving asks first, and a second conflict never replaces it | Saved every time: pages nobody asked for. Dropped: section 10 forbids it. Kept in browser storage: private text on shared computers | In part | M08. A browser crash still loses it. Only the conflict message changes |
| PX2, 2026-12-26, copies | "<title> (copy)" and move to it, or "Copy of <title>" and stay? | The first. It sorts beside its original | The first, also as the title inside the page | The second: copies sort away from their originals | Yes | M08, M15. One text |
| PX3, 2026-12-26, desktop save status | "Saved on this computer" or "Saved"? | The first. Colleagues cannot see it | The first, on the desktop only | "Saved": says more than is true | Yes | M08. Adds to the three words in section 10. One text |
| PX6, 2026-12-26, unused pictures | Deleted when an editor next opens the page, or by a daily server job? | On opening, if the file is more than a day old. No new job | On opening, if the draft has also not changed for a day and the file's id appears nowhere in it | By file age only: undo could bring back a missing picture. Server job: not worth it for files only editors can fetch | In part | M11. A job can be added later |
| PX8, 2026-12-26, page type | Seen and changed only in the list, or also in Page setup? | Only in the list. It is a label, not a look | Only in the list | Both: beside the width it would seem to change the page | Yes | M13, M15. Add one choice to Page setup |
| PX10, 2026-12-26, name of the type `blank` | "Page" or "Blank"? | "Page". A finished page called "Blank" seems empty | "Blank", always beside the word "Type" | "Page": everything in the list is one, so the filter would be unclear | No. The approved design says "Blank" | M13, M15. One text |
| PX12, 2026-12-26, how many columns an author can put in a row | The page format allows two or more columns in a row and sets no upper limit. How many can an author make by adding or dropping blocks? | 6, so that five or six headline numbers fit on a full page. A row that already has more is kept. | Up to 6. A row that arrives with more, such as one from an old dashboard, is kept as it is. Only adding another column to it is refused. | 4, as in the prototype: no row of five or six numbers. 12, as in today's Grid block: columns too narrow to hold anything on most pages. | Yes. | M06, M12. One constant. Lowering it later keeps the rows that exist. |
| PX13, 2026-12-26, moving a block sideways without a mouse | The design lists "Move up", "Move down" and "Put beside" as the ways to arrange blocks without dragging. With those three, a block can become a new column but can never go under the block in another column. | Add "Move left" and "Move right", mirrored in Arabic. | "Move left" and "Move right" are added. They put the block at the bottom of the next column on that side of the screen. Left always means left on the screen, also on an Arabic page, where that is the next column in reading order. At the outer edge they are greyed out. Each move is one undo and is announced. | Only the three actions in the design: the required layout cannot be built by keyboard. | Yes. | M06. Remove two entries. Pages are not affected. |
| PX16, 2026-12-26, when columns stack in the editor | A small window or an open chat panel can make the page narrow while someone edits it. Do columns stack then, as they do for readers on a phone? | Yes, below 600 pixels of page width. | Yes. When the page itself is narrower than 600 pixels, columns stack in the editor by the same rule as for readers, from one shared limit. The stored widths never change because of it. The gaps cannot be dragged while columns are stacked, and "Put beside" keeps working. | Never in the editor, only for readers: the editor would show a page no reader ever sees. | Yes. | M06, M14. One shared number. |
| PX20, 2026-12-26, opening the block menu from the keyboard | Which keys open the block menu? | Shift+F10 and the Menu key, plus Cmd or Ctrl with "/", because on German and French keyboards "/" needs Shift. | Escape, with the cursor in text, selects the block around it. Shift+F10 and the Menu key open the block menu when a whole block is selected. While the cursor is in text they keep opening the browser's own menu. Cmd or Ctrl with "/" opens the block menu from anywhere, but only where "/" needs no Shift. | Shift+F10 and the Menu key everywhere (recommended): takes away the browser's menu while writing. Only Cmd or Ctrl with "/": collides with the numbered list on German keyboards. | In part. The same keys, but not while the cursor is in text. | M05, M06. Three key bindings. |
| PX27, 2026-12-26, telling deleted data from data that is not shared | When a chart's data cannot be read, the app cannot tell whether it was deleted or is not shared with this person, because the access rules hide both in the same way. The spec asks the block to say which. | One read-only database function that says which, for members of the workspace. It is a small migration the spec does not list for this milestone. | One small read-only database function tells the two apart. It answers only "deleted" or "restricted" for ids the caller already has, only to members of that workspace, and never gives a name or an owner. Data from another workspace counts as deleted. If the question itself fails, the block says that the data is not shared, never that it was deleted. Only authors are told which of the two it is. Readers see "Not available". | One message for both, without a migration: "Deleted or not shared with you" leaves the author without a next step, and the spec asks for two. | Yes. | M07. Remove one function and show one message. |
| PX30, 2026-12-26, how many bars a chart shows | A chart with 58 counties shows the top ones and says "Showing the top 12 of 58". How many, and is it the same on every screen? | A fixed limit for each kind of chart, the same on a computer, a phone and paper. | A fixed limit for each kind of chart, the same on every screen and on paper. It applies only to charts set up through the new form with "largest first" or "smallest first". Dates, names in order, tables, charts written in SQL and charts from old dashboards keep today's much higher limit. The published page shows the same bars as the editor. | As many as fit the block's width: a phone would show fewer counties than the office sees. The fixed limit for every chart (recommended): would cut bars from old dashboards, and call the first dates "top". | In part. The fixed limit, for fewer charts. | M07, M12. One number for each kind of chart. |
| PX31, 2026-12-26, a filter when two datasets have a field with the same name | Two datasets on a page both have a field called "county". The author adds a County filter from one of them. Does the other dataset follow by itself? | Yes, when the name and the kind of data are the same. The author can turn it off for each block. | No. The filter follows the dataset it was chosen from. Every block on the other dataset says "Not filtered by County", tells the author that its own County is not linked yet, and offers "Filter this too". One click adds that whole dataset to the filter, as one undo. The list of fields names the data each one belongs to. | Follow both at once (recommended): a guess that is applied without asking, which the spec rules out. Only the chosen dataset until linking arrives in M24: the author would see the problem and have no way to fix it. | No, for the reasons above. | M10, M12. Fill in all matching datasets when a filter is made. Existing filters keep their list. |
| PX32, 2026-12-26, a filter that belongs to one block | A chart can have a filter of its own. Can readers change it? | Yes, with a small chip under the block's title that starts where the author left it. | Yes. A small chip under the block's title shows what the block is filtered to and starts where the author left it. Changing it changes only that block. | Fixed by the author, with "Always shows Kern": takes away something readers can do today. | Yes. | M10, M12, M14. Hide the chip for readers. Saved pages are not affected. |
| PX33, 2026-12-26, a page filter and a block's own filter on the same field | The page is filtered to one county and a chart has its own County filter. Which one counts? | The block's own, and the block says that it does not follow the page for that field. | The block's own, also while its chip says "All". The block says that it is not filtered by the page's County because it has its own. When an old dashboard had both on one field with different starting values, its numbers can change, so the conversion report names that chart. | Both apply, as on old dashboards: often leaves nothing to show, without saying why. | Yes, and added the report for old dashboards. | M10, M12. One rule, in one place. |
| PX37, 2026-12-26, an old filter on a column that a query computes | On an old dashboard a filter can work on a column that the chart's query computes, such as a month made from a date. New filters work only on fields of the data. What happens to such a chart? | It stops following and says so. A starting value becomes a fixed part of its query, so its numbers stay the same, and the report names the chart. | The chart stops following and says so. The filter's starting value becomes a fixed part of its query, so its numbers stay the same. A chart with such a fixed value shows its title, ending with the value, such as "Cases by county (Month: December)". The report names every chart that stops following, with or without a fixed value. | It stops following, and its numbers change to all rows: published numbers must not change on their own. Keep the numbers but say nothing on the page (recommended): readers would take December for the whole year. | In part. The same, and the fixed value is visible. | M12. In the converter, before old pages are moved. After that, page by page. |
| PX41, 2026-12-26, where the reading view can be seen before publishing exists | Pages can be published only from M16 on. Where is the reading view until then? | At the page's normal view address, with the flag on, for people who can edit the page, with a line that says it is a draft. Others see "This page is not published yet". | At the page's normal view address, for people who can edit the page, with the new editor switched on and a line that says it is a draft. Others see "This page is not published yet". The view inside the editor exists as well. Nobody who cannot edit the page receives any part of the draft, and people without access to the page see the usual "not found". Without the flag nothing changes. | Only as a view inside the editor: links to a chart could not be tried. | Yes. | M14. M16 replaces this for everyone except editors. |
| PX42, 2026-12-26, keeping the filters in reach while reading | The design wants the filter chips "always in reach" on a phone. How? | The bar sticks to the top as one line that scrolls sideways inside itself, and only on phones. | The bar sticks to the top while scrolling, on every screen and in the editor too. Chips wrap onto the next line. On a phone at most two lines stay visible, with the filters in use first, and one more chip, such as "3 more", opens the rest. A link to a chart scrolls so that the bar does not cover it. | One line that scrolls sideways, only on phones (recommended): goes against "nothing scrolls sideways" and hides filters in use. A "Filters" button at the bottom that opens a sheet: hides what the page is showing. | No, for the reasons above. | M10, M14. Style rules in one component. |
| PX54, 2026-12-26, the first reload after an update starts | The spec says the app reloads every minute while the database is being updated. Does the first reload also wait a minute? | No. The first one comes after about 5 seconds, then one every minute, because most people meet the message when the new version is already there. | The first one comes after about 5 seconds, then one every minute, 30 in all. | Always wait the full minute: a minute of waiting for something that is already done. | Yes. | M02. One number. |
| PX55, 2026-12-26, unsaved work when the update message appears | The update message can appear while something is not saved yet. Does the page still reload by itself? | It waits while an upload is running or a map is still saving, because those can finish behind the message. After 30 tries, "Try again" reloads and the browser asks first. Unsaved edits on a dashboard are lost, as the notice before the update says. | The automatic reload waits while an upload is running or a map is still saving. After 30 tries, "Try again" reloads and the browser asks first. Unsaved edits on a dashboard are lost, as the notice before the update says, and do not hold the reload. Each minute of waiting counts as a try, so the button appears after about 30 minutes at the latest. The work behind the message has to keep running, so the message lies over the app and does not replace it. | Reload whatever is open: breaks off uploads that would have finished. Also wait for unsaved edits on a dashboard: they can never be saved, so the page would never recover by itself. | Yes, and added that waiting counts as tries. | M02, M04. One condition in one place. |
| PX58, 2026-12-26, published pages that were broken before the rename | After the rename, the website goes live only if every published file passes a check. A page whose file is already missing today would block that. Does it? | No. Pages already broken the day before are listed, the owner sees the list, and they do not block. Anything that worked the day before must still work. | No, under narrow conditions. Only one thing counts as broken before: the file was already missing from the old folder in the copy run the day before, for the same page, the same publication and the same file. That run writes the list and shows it to the owner. A file that exists and was copied wrongly, a file a visitor cannot open, or a page published again since then blocks as before. The last check shows both lists. Whether to go live stays the owner's step. | Every page must pass, so broken ones are repaired or unpublished first: one old page nobody opens could stop or lengthen the release. | Yes, and narrowed what counts as broken before. | M04. One rule in the command, until the release. |
| PX59, 2026-12-26, a heading with nothing under it | The spec says that readers never see a heading with nothing under it. Taken word for word, that also hides a closing line such as "Thank you", or a heading alone in a column beside a chart. Which headings are left out? | Only those under which something was left out, as in the prototype. In a column or box, "under it" means inside that column or box. | A heading is left out only when at least one empty spot was left out under it and nothing else is there. "Under it" runs to the next heading of the same or a larger size, and stays inside the column or box the heading is in. A smaller heading that goes counts as left out for the larger one above it. Blank lines do not count as something. A heading that never had anything under it stays. | Every heading with only blank lines under it: hides words the author wrote on purpose. | Yes, and defined how far "under it" reaches. | M14. One rule in the function that prepares a page for readers. |
| PX61, 2026-12-26, the edit address opened on a phone | Editing on a phone is not planned. What does an author see who opens a page's edit address there? | The reading view, with the line "Open this page on a computer to edit it", whenever the window is narrower than 600 pixels. | On a phone, the reading view of the draft with that line. Filters can be tried. A phone is a device used mainly by touch whose screen is under 600 pixels on its shorter side, so turning it does not switch the view. A narrow or zoomed-in window on a computer keeps the editor, with its columns stacked. Tablets keep the editor too. | The reading view for every window under 600 pixels (recommended): takes editing away from people who zoom in or use a narrow window on a computer. The editor, squeezed into one column: dragging and precise selection do not work well by touch, and the spec leaves touch dragging out. | In part. The same view, but only on phones. | M14. One condition. |
| PX62, 2026-12-26, where someone is after "Make a copy" | Someone picks "Make a copy" for a page in the list. Do they stay in the list, or does the copy open? | They stay in the list. The copy appears in its sort order, and a message offers "Open the copy", because someone copying from a list often copies several, or renames first. | The copy opens at once in the editor, with the cursor at the end of its title and the message "This is the copy. The other page stays as it was." Going back leads to the list as it was. If the copy cannot be made, the person stays in the list and is told so. The same holds wherever "Make a copy" is offered, also when publishing again. | Stay in the list, with a message that offers "Open the copy" (recommended): one more step for the usual case, and the message goes away by itself. No sign was found that people copy several at once. | No, for the reasons above. | M15, M16. Leave out one navigation and add the message to the list. Copies already made are not affected. |
| PX63, 2026-12-26, copying a page that only some people can open | A page is limited to chosen people. One of them, who may edit it, makes a copy. Who can open the copy? | Only the person who made it, until they share it. A copy is never open to more people than its original. | Only the person who made it, until they share it. The people the original was shared with are not carried over, and workspace admins cannot open it either. A copy of a page that is not limited starts like any new page: a draft that is not published, which workspace admins can also open. | The copy starts like every new page, which workspace admins can also open: could open content to people the original keeps out. Copy the list of people as well: shows an unfinished copy to others before its author has decided to. | Yes, and settled what happens to pages that are not limited. | M08, M15. One value in one database function. Copies already made keep their setting. |
| PX67, 2026-12-26, a picture pasted from another page | Someone copies a picture on one page and pastes it into another. A page can show only its own picture files. What arrives? | An empty spot with the same description, until "Copy block" (M21) copies the file. | Until M21, an empty spot that keeps the description and the text under the picture, and says why it is empty: "The picture itself was not copied. Choose it again." From M21 on the picture comes along, with "Copy block" and with ordinary copy and paste. | An empty spot without a reason (planned at first): looks like a fault, and hides that the picture did not move. Copy the file already in M11: builds part of M21 early, in a milestone that is already above its planned size. Show the file from the other page: people who can open this page may not have access to that one. | In part. The same spot, with the reason in it. | M11, M21. Leave out one text, or copy the file earlier. |
| PX68, 2026-12-26, pictures in the desktop app | The desktop app cannot fetch pictures from the file storage. What does a page show there? | The description in the picture's place, also with an internet connection. Pictures cannot be added there. | The description, in the picture's place and at its size. A picture without one reads "Picture without a description". Pictures cannot be added there, and an empty spot says to use the browser. Pictures from old dashboards that have a web address still show, as today. | The description, and an empty box when there is none (planned at first): looks like a fault. Keep copies of the pictures on that computer: a new kind of file to keep up to date, for an app that is not released. | Yes, and added a text for pictures without a description. | M11, M14. Once the desktop app can fetch files, the pictures show there. Nothing stored has to change. |
| PX70, 2026-12-26, what the offline label counts | The list says "Offline ready" or "Partially offline". What counts when a page has pictures, or when its content is not on this computer? | A page with pictures is at most "Partially offline", because pictures are never kept. A page in the new format has no label when its content is not on this computer. Pictures with a web address, as on old dashboards, are not counted. | A page with a picture is at most "Partially offline". This holds for old and new pages, also when the picture has only a web address. Pictures only turn "Offline ready" into "Partially offline" and change nothing else. A page in the new format whose content is not on this computer has no label, whatever data is there. With the new editor switched off, the list keeps today's labels. | Count only pictures stored with the page (planned at first): old dashboards with pictures would say "Offline ready" and then show gaps. The spec says both formats. Do not count pictures at all: the spec says that they count. "Partially offline" when only the data is here: the page would not open. | In part. Pictures with a web address count as well. | M15, M16. One condition. If pictures are kept on the computer one day, the label can follow. |
| PX72, 2026-12-26, sharing and taking a page down from a phone | On a phone, a page's edit address shows the reading view (PX61). "Share" is the only way to publish a page or to take it down. Can it be reached there? | None. The options were the whole "Share" screen from the reading view, only unpublishing, or neither. | Yes, the whole screen. On a phone, the reading view at the edit address has a "Share" button for the people who have it on a computer. It opens the same screen in one column, with the same rules, checks and warnings: who can open the page, its address, publishing, updating and unpublishing. Unpublishing never waits for the page's charts or content to load. | Only unpublishing on a phone: takes away sharing and publishing that can be reached on a phone today, and needs a second, different screen. Neither, with a line that says so: a mistake in a public page would stay public until someone reaches a computer. | None was made. | M16. On phones, show only unpublishing, or leave the button out. |
| PX77, 2026-12-26, selecting a row, a callout or a canvas area with the keyboard | Escape selects the block around the cursor (PX20). How does someone select the row, callout or canvas area around that block without a mouse? | With Escape again. Each press selects the next thing further out, and Enter goes back in. | With Escape again. Each press goes one step out: from the text to its block, and then to the row, callout or canvas area around it. In a canvas area, the item the text lies in comes first. Enter goes back into a text block, and on a canvas area into a chart or map. On a row, a callout or a canvas area as a whole, Enter starts a new line below it. An open menu or toolbar closes before anything else. | Escape a second time selects nothing: a row could then not be moved, copied or deleted from the keyboard. An entry "Select the row" in the block menu: a longer menu for something one key can do. | Yes. | M05, M06, M09. Two key bindings. Pages are not affected. |
| PX80, 2026-12-26, the background of things on a canvas area | On a canvas area things can lie on top of each other. Which of them get a background of their own? | Text gets a white background and a thin frame, because text on a map cannot be read without. Charts, numbers and other gadgets get neither. | Everything gets a white background and a thin frame: text, numbers, charts, tables, maps and pictures, with a little space inside. A picture without a line of text under it may fill its frame to the edge. Readers see the same. | Only text (planned at first): numbers, axis labels and titles run into the map behind them. A switch for each item: one more setting, for something that has a good answer without it. | No. The approved prototype already answers this. | M09, M14. Style rules in one file. Pages are not affected. |
| PX86, 2026-12-26, text alignment and the name under a quote | The page format can store centered or end-aligned text, and who said a quote. No milestone gives authors a way to set either one. Should a milestone add it? | None was made. The question was whether a milestone gets the controls, or whether they are left for later. | No milestone gets them now. Whether to build them is the owner's decision, best made before everyone moves to the new editor (M19). Until then a page keeps and shows both when they come from an old dashboard, but offers no way to set or change them. | Add the controls to M05: more scope, which is the owner's decision, in a milestone that is already well above its planned size. Take both out of the page format: old dashboards would lose their alignment and the names under their quotes. | None was made. | M05, M19. Add the controls to a milestone. The page format already has a place for both, so nothing stored changes. |
| PX87, 2026-12-26, the name of the button that opens the publish screen | A button in the page bar opens the screen where someone chooses who can open a page, and publishes it. What is it called? | "Share", always. It is today's word, and most of what the screen holds is still true once a page is published. | "Share", before and after publishing. The main button on the screen itself says "Publish" or "Update public page". | "Publish", as in the prototype: wrong on a page that is already published, and it hides that the screen also decides who can open the page. "Publish" at first, and "Share" once the page is published: one button with two names is harder to find again and to explain. | Yes. | M16. Change one text and its translations. |
| PX88, 2026-12-26, what a page shared with the workspace says about its maps | A published page ends with "The numbers stay as they were that day." On a page published only to the workspace, members see maps with today's data, as on dashboards now. What should the page say? | Add "Maps show the current data." on a workspace page that has a map. | On a page published to the workspace that has a map, the line reads "Published December 25, 2026. The numbers stay as they were that day. Maps show the current data." If maps are the only data on the page, the sentence about the numbers is left out. In a PDF of such a page the last sentence names the day instead, such as "Maps show the data of December 26, 2026." Public pages keep the line as it is, because their maps stay as they were published. | Store the maps of workspace pages as they were on the day: members would lose live maps, which they have today, and it adds work to a milestone that is already large. Leave the line as it is: it would be false for maps. | Yes, and added the sentence for a PDF. | M16, M17. Leave out the sentences, or store the maps of workspace pages when publishing. Pages already published would then need an update. |
| PX89, 2026-12-26, pictures without a description, when publishing | Readers who cannot see a picture hear its description. Does the publish screen say when a picture has none? The list of warnings in the spec does not name it. | Yes, in the same quiet line as the empty spots, with a way to the first one. It never stops publishing. | Yes. The quiet line that says "2 spots are still empty" also says "1 picture has no description for people who cannot see it.", with a link to the first one. It counts picture blocks, the cover and the logo. It never stops publishing. | Leave it out, because the list in the spec does not have it: the prototype was approved with it, and it costs one line. Stop publishing until every picture has a description: leads to descriptions like "picture", which help nobody (PX5). | Yes. | M16. Leave out the line. Pages are not affected. |
| PX90, 2026-12-26, where a page is deleted | Publishing and deleting belong to the same milestone, but nothing says where a page is deleted. Today it is a red button in the editor's toolbar, and the list of dashboards has none. Where does it go? | A "..." menu at the end of the page bar with "Make a copy" and "Delete page". A question first says what goes with the page. A page that cannot be opened has the same menu. | In a "..." menu at the end of the page bar, with "Make a copy" and, below a line, "Delete page". Only people with admin access to the page see "Delete page", because only they can delete one. A question comes first. It says that the page and its pictures are deleted for everyone and that this cannot be undone, and for a published page also that its link stops working. A page that this version cannot edit, because it is damaged or was made with a newer version, offers only "Delete page". The desktop app has no "Make a copy" (PX64). Someone who would find nothing in the menu does not see it. On a phone the menu is not there. | At the bottom of the publish screen, beside "Unpublish": puts two ways to take a page away next to each other, one of them final. In the menu of the list of pages: cannot be reached from the page itself, and a wrong row is easy to hit. Both entries on a page that this version cannot edit (planned at first): "Make a copy" could only fail there. Also on a phone: final, and easy to touch by mistake. Unpublishing works there (PX72), and it can be added later. | In part. The same menu in the same place, but it offers each person only what works for them, and it is not on a phone. | M16. Move one menu entry, or add the menu to the reading view on a phone. |
| PX95, 2026-12-26, a map that cannot be saved while the app waits for an update | While the app waits for an update, it does not reload over a map that is not saved yet (PX55). A map whose save has failed, for example because someone else changed it, is not saved again by itself. It holds every try, so people read "The page will reload by itself" for 30 minutes before "Try again" appears. Is that acceptable? | Yes, keep the full 30 tries. The edits stay until the person chooses, and it can be changed later. | No, the button comes earlier. If something in the page still holds the reload at the tenth try, about 9 minutes after the message appeared, the screen changes to "This is taking longer than usual. You can try again now, or come back later." with "Try again". The automatic tries go on behind it, up to 30 in all, so the page still reloads by itself if the work finishes. "Try again" lets the browser ask first, so nothing is thrown away unasked. This goes for everything that holds the reload: a map, an upload and a file being converted. When nothing holds it, all stays as it was: a reload every minute, and the button after 30 tries. | Keep the full 30 tries (recommended): it keeps the edits until the person chooses, but so does an earlier button. The extra 20 minutes save nothing once the save has failed. Stop holding the reload for a map that cannot be saved, so that the browser asks sooner: the question would appear without anyone having pressed something, and the page stands still until it is answered. The wait would also have to know why a map was not saved. Reload over such a map without asking: the edits would be gone without a word. Add a sentence that says what the page is waiting for: one more text in every language, for a rare case. The browser's own question already warns before anything is lost. | In part, the edits still stay until the person chooses, but the button comes after about 9 minutes instead of 30. | M02. One number. With 30, the button comes only at the end. For the rename, that has to be live two weeks before it. |
| PX118, 2026-12-30, what stops publishing | The SQL behind a chart or a number can hold two statements. The chart shows only the last one, but publishing would count what both of them read. A name in a query that looks like the id of a dataset would count as well. Nothing uses this before pages can be published (M16). What should publishing do? | Require the first inside M16, and leave the second without a date. The other proposal was to leave both without a date. | Both are part of M16. (1) Publishing stops when the SQL of a chart or number has more than one statement, and says which one and what to do: "This chart can't be published because its SQL has more than one statement. Keep one statement, run it, then publish again." The sentence uses the name of the block, as the others do. A semicolon at the end, or inside a text, a name or a comment, does not count. (2) Only datasets that a query reads from are published. A result or a column that is named like the id of a dataset does not count as one. If a query cannot be read, everything it names counts, as planned, and the screen says that every column is published. | Leave both without a date: M16 would then publish more than the page shows, and the spec does not allow that. Only stop for two statements (recommended): the second rule is one condition in the same function. Without it, a page would publish more than a dashboard with the same query. Publish only what the last statement reads: the first statement would fail for readers, because its data is not there, and the chart with it. Only warn: the wider data would be public as soon as someone reads past the warning. | In part. The stop is part of M16 as recommended, and so is the second rule. | M16. Turn the stop into a warning, or leave the second rule out. Each is one condition. |
| PX124, 2026-12-30, the title of a copy of a page without a title | Someone copies a page that has no title. What is the copy called? Until now it kept an empty title, and only its name in the list became "Untitled page (copy)". From M15 on, the list shows the title of the draft, so that name would no longer be seen anywhere. | Put "Untitled page (copy)" in both places. | "Untitled page (copy)", translated, is both the name and the title of the copy. This holds for "Make a copy" and for "Keep mine as a copy". Such a copy opens with the whole title selected, so the first letter typed replaces it. A copy of a page with a title is "<title> (copy)" and opens with the cursor at the end, as before. | Keep the title empty, and only the name changes (until now): the list would show "Untitled page" twice. Keep the title empty, and let the list show the name instead: a page whose title was cleared would get its earlier title back in the list. Leave out "(copy)" in both places: the two rows cannot be told apart either. Leave the cursor at the end, as for other copies: the author would first have to delete words they never typed. | Yes. Added: the title is selected when the copy opens. | M08, M15. One function decides both texts, and one line the selection. Copies already made keep their title. |
| PX125, 2026-12-30, a page changed both in the desktop app and in the workspace | Changes made in the desktop app stay on that computer. Someone changes a page there, and the same page also gets a newer version in the workspace. What do they see when they open it in the desktop app? | The band that the browser shows when two people changed a page, with "Show their version". The version on the computer stays, and no copy is offered. | Their own version opens, and they can go on writing. Above it is a notice: "Someone else changed this page." (or "This page was changed in another tab or on another device." when it was themselves) and "Your version is saved on this computer.", with the button "Show the other version". That opens the workspace's version to read, also without a connection, with "Show my version" to go back. Going back and forth or leaving the page asks nothing and deletes nothing. Beside the other version is "Use this version". It asks first, with "Delete my version" and "Stay", and only then the person's own version goes. The same holds when the newer version arrives while the page is open: what they type is saved as their version, and the notice appears. Nothing is merged, and no copy is offered. | The browser's band as it is (recommended): it says that changes are not saved, stops the writing, and leaves only "Delete my version" as the way out. Open the workspace's version first, and offer the own one: the author would not find the text they wrote last. Keep the own version and say nothing: the author would go on writing on an old version without knowing it. Offer "Keep mine as a copy" as in the browser: it was decided earlier that the desktop app makes no copies. A copy would exist on this computer only. Merge the two versions: no milestone merges pages, and a wrong merge is hard to notice. | In part. The own version stays and there is no copy, as recommended. The band and what its button does are different. | The desktop app, after M18. Say so before the slice is built. The notice and its buttons are in one place, and nothing that is stored depends on the words. |
| PX129, 2026-12-30, the name readers see for a page without a title | An author clears the title of a page and publishes it. The published page has no title. What do readers see in their list and in search? The plan keeps the name the page had before. | None. It came up while the question about copies was answered. | "Untitled page", in the language of the person who publishes. Publishing never brings back an earlier title or the name a page was created with. | Keep the earlier name (planned): readers would see a title that the author removed. Store an empty name: every place that shows the name would need its own words for it. Some would show nothing. Do not publish a page without a title: a missing title harms nobody, and the author would be stopped for it. | There was none. | M16, M18. One line in M16. Names already published change with the next publish. |
| PX137, 2026-12-31, two filters on one field of an old dashboard | An old dashboard can have two filters on the same field, for example two County filters. Today both work at once. A chart that follows both shows only what both let through, and two charts that each follow a different one show a comparison. A new page has at most one page filter for a field, and a chart has at most one filter of its own for it. Which of the two stays, and what happens to a chart that followed only the other one? | Keep the first one on the page that has a starting value, or the first one when none has. A chart that followed only the other one gets that one as its own filter, with its starting value. A chart that followed both loses the other one, and is listed under "numbers may change" when both had a starting value. The same rule holds inside one chart. The report names the page, both filters, both starting values and which was kept. | The first filter on the page that has a starting value stays, or the first one when none has. A chart that followed only the other one keeps that one as its own filter, with its starting value. Its numbers stay, and readers can still change it. A chart that followed both now follows only the one that stays. The other filter gives up only the field they share: if it also works on other fields, it stays on the page for those. When a chart ends up with two filters of its own on one field, the same rule decides between them, and those it had before come first. The conversion report names the page, both filters, both starting values, which one stayed and every chart that got a filter of its own. A chart is listed under "numbers may change" when it lost one of two filters with different starting values. | Keep the first one and drop the other everywhere: a comparison of two counties would become the same county twice. The report would say so, but nobody could have such a page converted correctly. The same as chosen, but a page whose two filters have different starting values is listed as failed: that page would not be converted at all, although everything on it can be kept except what two filters did together. The report names it either way, before anything changes. Keep both on the page, each for the charts that followed it: two chips for one field. A click on a county, or a link that brings one along, would not know which of the two to set. Only name such pages for now, and add the rule when the report finds one: the report is read shortly before everyone is moved. The change would then hold that up. | Yes. Added: the other filter gives up only the shared field, the same rule for a chart that ends up with two filters of its own, and equal starting values are not listed. | M12. One rule in the converter, before old pages are moved. After that, page by page. |
| PX138, 2026-12-31, embedded web pages and typed tables while a filter is in use | Old dashboards can hold two kinds of blocks that read no data: a web page from elsewhere, shown inside a frame, and a table whose values someone typed in. Converted pages keep both, and nobody can add new ones. While a filter is in use, every chart that it does not reach says "Not filtered by County". Do these two say it as well? Old dashboards say nothing there. | They say it too, without a reason. A typed table can hold numbers, and an embedded page can be a chart: without the line, a reader who chose Kern takes them for Kern's. | Yes. While a filter is in use, both say "Not filtered by County", like a chart that does not follow it. No reason is added, for readers or for the author, because there is nothing to change. While no filter is in use, nothing is shown. Text and pictures say nothing, as before. | They say nothing, as on old dashboards: the page would look as before, but the table under a filter set to Kern is not Kern's, and nothing would say so. Only the typed table says it: a frame can show a chart from another site. Readers cannot tell that the filter does not reach into it. Say it with a reason, such as "This comes from another website.": the author put the block there and knows it. They could do nothing about it, and it would be more text in every language. Let the author turn the line off for one block: it could then be turned off above numbers too. It can be added later if the line gets in the way. | Yes. | M12. One condition in the rule that decides which blocks say it. Saved pages are not affected. |
| PX140, 2027-01-01, a chart on an old dashboard with a query but no question | A chart on an old dashboard has a question and a query. When the question was left empty, the dashboard does not draw the chart, even if it has a query. In its place stands a card: "Add a prompt and generate SQL to configure this visualization." New pages draw every chart that has a query. What becomes of such a chart when the dashboard is converted? | Leave it out and name it in the report, like content in unused columns. The page looks the same, and nothing new appears. | It becomes an empty spot in the same place, like a chart that nobody finished. Readers see nothing there. The author sees the card for setting up a chart, and can set it up or delete it. The old query is not carried over. It stays in the stored copy of the old dashboard. The conversion report lists the chart under "something lost", so that someone looks at it before anything is converted for real. A question of only spaces counts as a question, as today: the old dashboard draws that chart, and the new page does too. | Leave the chart out completely, like content in unused columns (recommended): readers would see the same. But content in unused columns cannot be seen by the author either, while this chart has a visible place on the old dashboard. It would be gone from the page, and only the report would say so. Draw the chart from its query, and list it in the report: results that the dashboard does not show today would appear when it is converted, without anyone having chosen that. Keep the query in the empty spot, switched off until the author turns it on: the page format has no such switch, and that format is fixed. A new setting for a few old charts is not worth a change to it. | In part. Nothing new appears and the report lists the chart, as recommended. Its place stays on the page. | M12. One rule in the converter, before old dashboards are converted for real. After that, page by page, from the stored copy. |

## 18. What is not known yet

| Unknown | Settled by |
| --- | --- |
| How many published files production has, and so how long P2 takes | The copy command's dry run, then staging |
| Whether real dashboards convert well. The local database has only three | M12's dry run on an export |
| Whether the website can be held during P2. The host documents a setting for it, and the owner has to confirm it on this project | The owner, before P2 |
| Reports, scripts or plan texts outside the repository that use the old names | The owner lists them before P2 |
| Safari, Firefox and screen readers with the editor. The trial ran only in headless Chromium | M05 and M06 |
| Whether map queries run with outside access turned off, and what the service costs | M29 |
| The sizes in this spec. The trial came out larger than planned | Re-estimated when the plans are written |
