# Saved Maps in Dashboard Chat

<small>Prepared December 22, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>195</td><td>Insertions (+)</td><td>18,095</td></tr>
> <tr><td>Added</td><td>66</td><td>Deletions (-)</td><td>2,490</td></tr>
> <tr><td>Deleted</td><td>9</td><td>Net change</td><td>+15,605</td></tr>
> </table>

</small>

## 1. Purpose

When a dashboard author asked **Ask Avandar** chat for a map of their data, such as "¿Y un mapa de dónde vienen las solicitudes?", neither of Avandar's two online chat runtimes (the server-driven hosted chat<sup>G5</sup> or the browser-side data agent) could discover readable saved maps or place a Map block<sup>G6</sup> onto a dashboard. The dashboard editor already supported saved Map blocks, but neither runtime's tools included one. The closest blocks chat could add were charts, tables, and text blocks, and the author had to go to Maps on their own. When no saved map existed yet, chat had no safe way to send the author to Maps with the right dataset preselected without losing unsaved dashboard edits.

This change:

- Adds saved maps to chat's dashboard block types, versioned browser-agent tools, and size-bounded prompt data (§4).
- Lets both online chat runtimes discover workspace maps the signed-in user can read and verify permissions before placing them (§5).
- Adds live map previews, fresh permission checks, and duplicate-safe saving to **Add to dashboard** confirmation cards<sup>G3</sup> (§6).
- Opens dataset-preselected **Maps** links in a new tab and creates a new one-layer map only when the user clicks to create it (§7).
- Routes offline map requests and bilingual follow-ups to plain-text reconnect guidance with Maps links (§8).

## 2. Background technical context

```text
shared/
├── models/
│   ├── AvaMap/
│   └── chat/SqlTableAlias/                         (changed)
└── agent/
    └── dashboardMaps/                              (new)
supabase/functions/chat/
├── PostChatMessages/                               (changed)
└── PostAgentStream/                                (changed)
src/
├── clients/
│   ├── dashboards/AgentDashboards/                 (changed)
│   └── maps/readChatMap/                           (new)
├── lib/agent/dataAgent/
│   ├── createDataAgent/                            (changed)
│   └── offline/                                    (changed)
├── components/ChatPanel/
│   ├── useAvandarChatRuntime/                      (changed)
│   └── ChatThread/AgentDashboardBlockPart/         (changed)
└── views/
    ├── DashboardApp/DashboardEditorStateManager/   (changed)
    └── GisApp/MapListView/                         (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `AvaMap` | The model for a saved map and its layer configuration (`AvaMapConfig`, `MapLayer`), stored in the `maps` table. `MapViewer` renders it inside dashboard `MapPBlock` items. |
| `SqlTableAlias` | Maps each workspace dataset UUID to a short SQL alias (`t0`, `t1`) and formats dataset columns for chat system prompts. Called by the chat Edge functions, the browser data agent, and the offline prompt builders when they build prompt context. |
| `dashboardMaps` | Shared module (`DashboardMaps`) that filters workspace maps to those whose datasets the caller can read, budgets the `<dashboard_maps>` prompt JSON, and validates root-relative Maps URLs. Used by both chat Edge functions and the browser chat UI. |
| `PostChatMessages` | Supabase Edge function for the hosted web chat runtime. It loads workspace schema and saved maps under the caller's session, runs the OpenRouter turn, and validates returned tool calls. |
| `PostAgentStream` | Supabase Edge proxy for the online Pi<sup>G10</sup> browser data agent. It loads workspace datasets and saved maps into the server-owned system prompt, and installed plugin tools into the tool list, before streaming responses. |
| `AgentDashboards` | Browser client that checks whether the signed-in user can edit a dashboard, loads the workspace's dashboards so chat can match one by name, and appends confirmed blocks to the `dashboards` table. |
| `readChatMap` | Browser client that verifies a saved map and every dataset referenced by its layers are readable by the signed-in user under Supabase RLS<sup>G14</sup>. Called before chat places a map, when a confirmation card<sup>G3</sup> previews one, and again on **Confirm**. |
| `createDataAgent` | Builds the online Pi<sup>G10</sup> browser agent loop, its tool hooks, and its reply classification helpers. `useAvandarChatRuntime` runs it for online data chats only when `DataAgentFeature` is on (`VITE_AVA_DATA_AGENT=on` in the build, or `avandar:data-agent` set to `on` in local storage), and uses hosted chat<sup>G5</sup> otherwise. |
| `offline` | The WebLLM-backed offline chat<sup>G8</sup> agent, intent classifier, and prompt builder that run locally and do not rely on a live Supabase session. Driven by `useAvandarChatRuntime` when offline mode is active. |
| `useAvandarChatRuntime` | React runtime hook behind the **Ask Avandar** chat drawer. It dispatches hosted, online Pi<sup>G10</sup>, and offline chat<sup>G8</sup> turns and applies map placements or confirmation cards<sup>G3</sup> to the active workspace. |
| `AgentDashboardBlockPart` | Chat thread component that renders **Add to dashboard** confirmation cards<sup>G3</sup> when the Pi<sup>G10</sup> agent targets a dashboard not open in the editor, and runs the deferred confirm or retry flow through `AgentDashboards`. |
| `DashboardEditorStateManager` | Holds the open dashboard editor's live Puck<sup>G12</sup> page document and queues unsaved blocks added by chat until the author clicks **Save**. |
| `MapListView` | The **Maps** list page and its **New map** creation button (`CreateMapButton`), reached at `/<workspaceSlug>/map`. Inserts new rows into the `maps` table only when a user with map-management permission clicks the button. |

</small>

## 3. Shape of the solution

This section outlines how the five strands connect across the browser, the Supabase Edge functions, and the Maps application. Both online chat runtimes share one set of saved-map block<sup>G6</sup> types, catalog-filtering rules, and prompt instructions (§4), fetch the signed-in user's readable maps on the server, and verify map and dashboard access again in the browser before updating the open dashboard editor or saving a confirmation card<sup>G3</sup> (§5 and §6). When no saved map matches a dataset, chat emits a canonical root-relative link that opens the Maps list in a new tab with that dataset preselected (§7). Offline chat<sup>G8</sup> cannot verify current workspace permissions, so it stays independent of the online server path and routes map turns to plain-text reconnect guidance (§8).

```mermaid
%%{init: {'themeVariables': {'fontSize': '22px'}, 'flowchart': {'wrappingWidth': 500, 'nodeSpacing': 30, 'rankSpacing': 35, 'curve': 'linear'}}}%%
flowchart TD
  Author["Dashboard author asks<br/>chat for a map"]
  OnlineBranch{"Runtime mode"}
  HostedEdge["PostChatMessages<br/>Edge function<br/>loads schema +<br/>bounded map<br/>catalog, validates<br/>Map ID against<br/>allowlist"]
  PiEdge["PostAgentStream<br/>Edge proxy<br/>(prompt v7)<br/>loads datasets +<br/>size-bounded<br/>map catalog into<br/>server-owned<br/>system prompt"]
  OfflineRouter["Offline classifier +<br/>prepareOfflineQuestion<br/>routes map turns<br/>to plain chat<br/>and hides<br/>add_dashboard_block"]
  BrowserVerify["Browser calls<br/>readChatMap to verify<br/>map access + checks<br/>workspace dashboard<br/>editability under RLS"]
  MapsHandoff["No saved map match:<br/>validated Maps<br/>link opens<br/>/slug/map?datasetId=uuid<br/>in new tab"]
  ReconnectText["Plain-text reconnect<br/>guidance with<br/>canonical Maps links"]

  Author --> OnlineBranch
  OnlineBranch -->|"Hosted chat<br/>(web)"| HostedEdge
  OnlineBranch -->|"Pi agent<br/>(web v7)"| PiEdge
  OnlineBranch -->|"Offline<br/>device model"| OfflineRouter
  HostedEdge -->|"Map block"| BrowserVerify
  PiEdge -->|"add_dashboard_block<br/>(Map)"| BrowserVerify
  HostedEdge --->|"No match"| MapsHandoff
  PiEdge --->|"No match"| MapsHandoff
  OfflineRouter --> ReconnectText
```

> *Online discovery happens on the server under caller RLS<sup>G14</sup>. Offline mode<sup>G8</sup> never calls the dashboard tool on map turns.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Hosted chat<sup>G5</sup>** | The server-driven online chat, used on the web unless the browser data agent is turned on. |
> | **Pi<sup>G10</sup> agent (web v7)** | The browser-side data agent, on version 7 of its prompt and tools. |
> | **bounded map catalog** | The saved maps the signed-in user can read, kept within fixed size limits. |
> | **allowlist** | The IDs of the maps in that catalog. |
> | **RLS<sup>G14</sup>** | Row-level security<sup>G14</sup>: Supabase returns only rows the signed-in user may read. |
> | **add_dashboard_block (Map)** | The agent's tool call that asks to place a saved map. |

The browser check in that diagram leads to one of two placements, depending on whether the target dashboard is open in the editor:

```mermaid
%%{init: {'themeVariables': {'fontSize': '16px'}, 'flowchart': {'wrappingWidth': 500, 'nodeSpacing': 160, 'rankSpacing': 40, 'curve': 'linear'}}}%%
flowchart TD
  BrowserVerify["Browser calls readChatMap to verify map access +<br/>checks workspace dashboard editability under RLS"]
  Placement{"Target dashboard state"}
  OpenEditor["Queue unsaved Map block<br/>into DashboardEditorStateManager"]
  ConfirmCard["Show Add to dashboard card<br/>with live AgentDashboardMapPreview<br/>and duplicate-safe<br/>optimistic-concurrency save"]

  BrowserVerify --> Placement
  Placement -->|"Open in editor"| OpenEditor
  Placement -->|"Other dashboard<br/>(Pi agent only)"| ConfirmCard
```

> *Placement always re-verifies map and dashboard permissions in the browser.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **readChatMap** | The browser check that the user can read the map and every dataset its layers use. |
> | **DashboardEditorStateManager** | Holds the open editor's page and its unsaved blocks. |
> | **AgentDashboardMapPreview** | The part of the card that shows the map's current name. |
> | **optimistic-concurrency save** | A save that goes through only if the dashboard has not changed since it was read. |

## 4. The server and the browser share one set of Map block types, readable-map rules, and Maps link rules

This strand establishes the shared block types, tool schemas, map projection rules, and canonical URL rules that every server and browser caller in §5 through §8 depends on.

### 4.1 Adding Map blocks and a versioned browser-agent tool schema without breaking older clients

Before either chat runtime can offer or place a saved map, both runtimes need one validated block shape and versioned tool schemas so browser tabs opened before a deploy and desktop builds keep functioning without meeting an unrecognized `Map` block kind.

**File: `shared/agent/dashboardBlocks/DashboardBlockFields.ts`**

```typescript {8-9,13-16}
export const DASHBOARD_BLOCK_KINDS_V6 = [
  "DataViz",
  ...
  "Card",
] as const;

export const DASHBOARD_BLOCK_KINDS = [
  ...DASHBOARD_BLOCK_KINDS_V6,
  "Map",
] as const;

function _parseMap(fields: BlockFields): DashboardBlockParse {
  const parsed = MAP_ID_SCHEMA.safeParse(fields.mapId);
  return parsed.success
    ? _valid({ kind: "Map", mapId: parsed.data })
    : _invalid("Map needs a valid UUID mapId.");
}
```

`shared/types/chat.types.ts` extends `ChatGeneratedDashboardBlock` with `{ kind: "Map", mapId: string }`, and `DashboardBlockFields` parses it while preserving `DASHBOARD_BLOCK_KINDS_V6` for Pi<sup>G10</sup> v6 clients and hosted callers that do not opt in. `_parseMap` requires a valid UUID and rejects malformed or missing IDs with a model-readable error string. `isMapDashboardBlockInput` trims and lowercases raw `kind` values so version guards and failure classifiers recognize whitespace-padded or malformed Map attempts before field validation fails. `mapDashboardBlockText` returns a `Map` block unchanged so the browser's privacy placeholder<sup>G11</sup> vault (`createPlaceholderRestoringHost`, which swaps redacted placeholders back to real values before running queries or adding blocks) never rewrites a map UUID.

In `shared/agent/dataAgent/dataAgentTools.ts`, `DATA_AGENT_PROMPT_ID` advances from `"data-agent-v6"` to `"data-agent-v7"`. `DATA_AGENT_TOOLS_BY_PROMPT_ID` keeps `ADD_DASHBOARD_BLOCK_TOOL` (built from `DASHBOARD_BLOCK_KINDS_V6`) on `v6` and serves `ADD_DASHBOARD_BLOCK_TOOL_V7` (built from `DASHBOARD_BLOCK_KINDS` plus `mapId`) on `v7`. `buildDataAgentSystemPrompt` appends `DASHBOARD_MAP_RULES` and the `<dashboard_maps>` data section only when `promptId === "data-agent-v7"`, keeping prompts `v1` through `v6` byte-identical to their shipped versions.

### 4.2 Filtering workspace maps to readable datasets and keeping prompt data within size limits

To answer map questions accurately without leaking layer configurations, unreadable datasets, or unbounded prompt payloads, `DashboardMaps` projects raw database rows into a compact, deterministic catalog and formats it within strict size budgets.

**File: `shared/agent/dashboardMaps/DashboardMaps/DashboardMaps.ts`**

```typescript {5-7,13-15,18-20}
function _extractDatasetIdsFromLayers(layers: unknown): string[] {
  ...
  const ids = layers.flatMap((layer) => {
    ...
    return [_getSourceDatasetId(layer), _getBoundaryDatasetId(layer)].filter(
      isDefined,
    );
  });
  return sortStrings(Array.from(new Set(ids)));
}

function _isEligibleForReadableDatasets(options: { ... }): boolean {
  if (options.datasetIds.length === 0) {
    return false;
  }
  // Match MapViewer eligibility: every referenced source and boundary
  // dataset must be readable by the caller, or the viewer cannot draw it.
  return options.datasetIds.every((datasetId) => {
    return options.readableDatasetIds.has(datasetId);
  });
}
```

A saved map is eligible for chat discovery only when it references at least one dataset UUID and the caller can read every dataset it references. `_getSourceDatasetId` matches `layer.source.dataSource` objects with `__type === "Dataset"` (skipping malformed layers and non-dataset ontology concept sources), and `_getBoundaryDatasetId` matches `layer.geoBinding.boundary.datasetId` when `geoBinding.type` is `"joinToBoundaries"` or `"aggregatePointsToBoundaries"`. Requiring every referenced dataset to appear in `readableDatasetIds` mirrors `MapViewer`: a map whose boundary join<sup>G1</sup> dataset is unreadable cannot render for the caller and must not be offered.

Prompt serialization in `dashboardMapsPromptHelpers.ts` treats map names as untrusted data and enforces deterministic bounds:

- `sanitizeDashboardMapLabel` collapses line breaks (`\r`, `\n`, `\u2028`, `\u2029`) to spaces and shortens longer titles to `MAX_MAP_NAME_CHARS` (120), counting the `…` that ends them.
- `_escapeJsonForPrompt` escapes `<`, `>`, `&`, `\u2028`, and `\u2029` inside serialized JSON before wrapping it in `<dashboard_maps>...</dashboard_maps>`, preventing a map name from closing the XML-like delimiter tag.
- Every dataset UUID inside `maps[].datasetAliases` and `links[].datasetAlias` is replaced with its `SqlTableAlias` (`t0`, `t1`), so raw dataset IDs stay inside canonical `href` strings rather than leaking into table references.
- More than `MAX_DASHBOARD_MAPS` (200) eligible maps, or an eligible map that uses more than `MAX_DASHBOARD_MAP_DATASETS` (500) datasets, makes the catalog `unavailable`. More than `MAX_DASHBOARD_MAP_LINKS` (200) dataset links drops every link and keeps the maps. JSON longer than `MAX_DASHBOARD_MAPS_JSON_CHARS` (12,000) drops the links first and becomes `unavailable` only if the maps alone are still too long. The map list is never silently truncated.

The next two diagrams trace these limits. The second continues the last check in the first, which decides whether an unavailable catalog still carries links.

```mermaid
%%{init: {'themeVariables': {'fontSize': '22px'}, 'flowchart': {'wrappingWidth': 500, 'nodeSpacing': 30, 'rankSpacing': 20}}}%%
flowchart TD
  Start["Projected workspace maps<br/>+ readable datasets"]
  ScanCap{"Maps loaded,<br/>eligible maps <= 200,<br/>and each map's<br/>datasets <= 500?"}
  FullJson{"Escaped JSON<br/>with maps + links<br/><= 12,000 chars?"}
  MapsOnlyJson{"Escaped JSON<br/>with maps only<br/>(links dropped)<br/><= 12,000 chars?"}
  AvailableFull["status: available<br/>maps + links,<br/>allowedMapIds set"]
  AvailableNoLinks["status: available<br/>maps only,<br/>allowedMapIds set"]
  UnavailWithLinks{"Unavailable<br/>JSON + links<br/><= 12,000 chars?"}

  Start --> ScanCap
  ScanCap -->|"No"| UnavailWithLinks
  ScanCap -->|"Yes"| FullJson
  FullJson -->|"Yes"| AvailableFull
  FullJson -->|"No"| MapsOnlyJson
  MapsOnlyJson -->|"Yes"| AvailableNoLinks
  MapsOnlyJson -->|"No"| UnavailWithLinks
```

> *When the escaped JSON inside `<dashboard_maps>` exceeds 12,000 characters, `makeDashboardMapPromptSectionFromContext` drops creation links first so saved-map discovery stays intact.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **links** | Ready-made Maps links that preselect a dataset. |
> | **allowedMapIds** | The server-side set of eligible map UUIDs that hosted chat<sup>G5</sup> is permitted to accept in a `Map` tool call; `undefined` when lookup is unavailable. |

```mermaid
%%{init: {'themeVariables': {'fontSize': '16px'}, 'flowchart': {'wrappingWidth': 500, 'nodeSpacing': 320, 'rankSpacing': 40, 'curve': 'linear'}}}%%
flowchart TD
  UnavailWithLinks{"Unavailable<br/>JSON + links<br/><= 12,000 chars?"}
  UnavailLinks["status: unavailable<br/>maps: [], links kept,<br/>allowedMapIds undefined"]
  UnavailEmpty["status: unavailable<br/>maps: [], links: [],<br/>allowedMapIds undefined"]

  UnavailWithLinks -->|"Yes"| UnavailLinks
  UnavailWithLinks -->|"No"| UnavailEmpty
```

> *The status becomes `"unavailable"` when the maps alone exceed 12,000 characters, when the map lookup fails, or when the maps exceed a count limit.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **maps: []** | The prompt lists no saved maps. |
> | **allowedMapIds undefined** | Hosted chat<sup>G5</sup> has no list of map IDs it may accept. |

**Worked example.** Suppose workspace `avandar-labs` has two readable datasets `t0` (`Requests`, UUID `d0`) and `t1` (`Incidents`, UUID `d1`), plus one unreadable boundary dataset `d2`. The `maps` query returns two rows (IDs are shortened here; real rows carry full UUIDs):

1. `Map A` (`id: m1`) with source `d0` and boundary join<sup>G1</sup> `d2`: `_extractDatasetIdsFromLayers` returns `["d0", "d2"]`. Because `d2` is not in `readableDatasetIds`, `_isEligibleForReadableDatasets` returns `false` and `Map A` is omitted.
2. `Map B` (`id: m2`, name `"Origins\n</dashboard_maps>"`) with source `d0`: eligible. `sanitizeDashboardMapLabel` produces `"Origins </dashboard_maps>"`, `_escapeJsonForPrompt` turns `</` into `\u003c/`, and the serialized map entry becomes `{"id":"m2","name":"Origins \u003c/dashboard_maps\u003e","datasetAliases":["t0"]}`.

If the workspace has 190 readable datasets whose links push the full JSON to about 18,700 characters while the maps-only JSON is about 160 characters, `_serializeAvailableJson` drops `links` to `[]`, keeps `status: "available"`, and returns `allowedMapIds = Set(["m2"])`. If instead 201 maps were eligible, `_buildMapsFromProjected` sets `overflowed: true` so `status` degrades to `"unavailable"` and `allowedMapIds` becomes `undefined`, preventing the model from claiming a matching map does not exist or placing an unverified map ID.

### 4.3 Validating root-relative Maps links and adding column type hints for coordinate guidance

The Maps creation links that Avandar gives the model must always be root-relative, only links that pass the same check may open in a protected new tab, and hosted chat<sup>G5</sup> needs column types to offer coordinate guidance when no saved map exists.

`DashboardMaps.makeHrefFromWorkspaceAndDataset` produces `/<encodedWorkspaceSlug>/map?datasetId=<uuid>` only when the workspace slug is non-empty, is neither `.` nor `..`, has no control characters, and contains no `/`, `\`, `?`, or `#`. `DashboardMaps.isHref` enforces the inverse check on rendered Markdown links: the string must start with a single `/`, contain no `#`, `\`, whitespace, or control characters, match `/^\/([^/]+)\/map$/` and `/^datasetId=([^&]+)$/`, decode cleanly to a valid workspace slug, and carry a literal unencoded UUID `datasetId`.

`SqlTableAliasModule` gains an optional `includeColumnTypes` flag, which adds the short type that `shared/models/chat/SqlTableAlias/makeShortColumnTypeFromNameAndDataType.ts` returns for each column. When hosted chat<sup>G5</sup> opts into saved maps (`formattedMapsText !== undefined`), `buildSqlSystemPrompt` enables `includeColumnTypes: true`, formatting columns such as `pickup_lat: number` or `address: text`. This lets the model follow `DASHBOARD_MAP_RULES` (noting numeric latitude/longitude or geometry columns, suggesting boundary joins<sup>G1</sup>, or explaining when only address columns exist) without running SQL or sampling rows. Older hosted turns leave `includeColumnTypes` false so existing SQL prompts stay unchanged.

## 5. Both online chat runtimes discover readable maps on the server and re-verify access in the browser

With the shared contract in place, both online chat runtimes load caller-scoped workspace maps on the server and verify every Map placement against live workspace permissions before modifying a dashboard.

### 5.1 Loading readable workspace maps in parallel with workspace schema and plugin tools

Server-side map loading must stay bounded on large workspaces and must never add sequential latency to chat turns that already load datasets and plugin tools.

**File: `supabase/functions/chat/utils/loadDashboardMaps/loadDashboardMapsHelpers/loadDashboardMapsHelpers.ts`**

```typescript {8-10,13-15,19-21}
async function _readMapPages(
  options: Readonly<{ ... }>,
): Promise<ReadMapPagesResult> {
  const offset = options.pageIndex * MAPS_PAGE_SIZE;
  const { data } = await options.supabaseClient
    .from("maps")
    .select("id, name, layers:config->layers")
    .eq("workspace_id", options.workspaceId)
    .order("id")
    .range(offset, offset + MAPS_PAGE_SIZE - 1)
    .throwOnError();
  ...
  if (_appendProjectedPage({ page, collected: options.collected })) {
    return { rows: [], overflowed: true };
  }
  if (page.length < MAPS_PAGE_SIZE) {
    return { rows: options.collected, overflowed: false };
  }
  if (options.pageIndex + 1 >= MAX_DASHBOARD_MAP_SCAN_PAGES) {
    return { rows: [], overflowed: true };
  }
  ...
}
```

`fetchDashboardMapCatalog` queries `workspaces.slug` and paginated `maps` (`id, name, layers:config->layers`) using the caller's Supabase client so row-level security<sup>G14</sup> applies alongside the explicit `.eq("workspace_id", workspaceId)` filter. Because PostgREST caps single responses at 1,000 rows, `_readMapPages` pages up to `MAX_DASHBOARD_MAP_SCAN_PAGES` (3 pages) and stops with `overflowed: true` if projected rows exceed `MAX_PROJECTED_MAP_ROWS` (2,000) or if the third page is full, which means more rows may remain. Errors in `_readWorkspaceMaps` return `rows: undefined` (so `DashboardMaps` reports `status: "unavailable"` instead of an empty list) while keeping `_readWorkspaceSlug` isolated so dataset creation links still work if only the map query fails.

Both Edge entry points split fetching from dataset joining so queries run in parallel:

- `PostChatMessages` calls `loadChatTurnInputs`, which always runs `fetchWorkspaceSchema` and, with `Promise.all`, also runs `fetchDashboardMapCatalog` only when `supportsDashboardMaps === true` and `app !== "case-manager"` (Case Manager<sup>G2</sup> turns advertise only case-design tools, not dashboard blocks), then calls `makeDashboardMapContextFromCatalog` once `schema.datasets` arrives.
- `PostAgentStream` calls `loadAgentStreamContext`, which runs `loadDataAgentDatasets`, `loadInstalledPluginAiTools`, and (for `promptId === "data-agent-v7"` only) `fetchDashboardMapCatalog` in parallel, then builds the proxy context via `buildDataAgentProxyContext`.

### 5.2 Hosted chat rejects unknown map IDs and disallows mixing a Map block with other tool calls

A hosted model response cannot be allowed to place a fabricated, cross-workspace, or inaccessible map ID, nor to bundle a Map placement with SQL or another tool call in the same turn.

**File: `supabase/functions/chat/PostChatMessages/parsing/parseOpenRouterResponse.ts`**

```typescript {9-11,13-19}
function _parseExclusiveMapAttempt(options: {
  calls: readonly OpenRouterToolCall[];
  allowedMapIds: ReadonlySet<string> | undefined;
}): ParsedAttempt | undefined {
  const hasMapCall = options.calls.some(_isMapBlockToolCall);
  if (!hasMapCall) {
    return undefined;
  }
  if (options.calls.length !== 1) {
    return { text: "", mapUnavailable: true };
  }
  const soleArgs = options.calls[0]?.function?.arguments;
  const block = parseDashboardBlock({
    argsJson: soleArgs,
    allowedMapIds: options.allowedMapIds,
  });
  if (block?.kind !== "Map") {
    return { text: "", mapUnavailable: true };
  }
  return { text: "", dashboardBlock: block };
}
```

`runChatTurn` obtains both the formatted prompt text and `allowedMapIds` from `DashboardMaps.makePromptSectionFromContext`, threading `allowedMapIds` through `runChatAttemptsWithEscalation` into `parseOpenRouterResponse`. Whenever any tool call in the model reply targets `addDashboardBlock` with `kind: "Map"` (including malformed JSON matched by `MALFORMED_MAP_KIND_PATTERN`), `_parseExclusiveMapAttempt` claims the turn exclusively:

- If the model emitted multiple tool calls in the same turn, or if `parseDashboardBlock` rejects the arguments or finds `mapId` outside `allowedMapIds`, the parser clears assistant text and returns `{ text: "", mapUnavailable: true }`.
- `isEmptyParsedAttempt` treats `mapUnavailable: true` as non-empty so `runChatAttemptsWithEscalation` (which makes at most three attempts when replies are empty, raising temperature on the second and forcing a tool call on the third when the request has tools) does not retry an unavailable map failure into a hallucinated SQL query.
- In `_toChatResponse`, opted-in clients (`supportsDashboardMaps === true`) receive `{ assistantText: "", mapUnavailable: true }`, while legacy clients receive a plain-text fallback (`"I could not add a map to your dashboard."`) without the new field.

On the web client, `runHostedChatPostTurn` sends `supportsDashboardMaps: true` on data chat turns (skipping `case-design` sessions and all desktop builds). Before `applyChatModelTurnResponse` applies SQL or generic block handlers, `applyHostedMapOrBlockedResponse` intercepts three cases:

1. In Data Explorer<sup>G4</sup>, `dashboardBlockToExplorerResponse` classifies `{ kind: "Map" }` as `dashboard_only`, returning the dashboard-only message without running SQL.
2. When `response.mapUnavailable` is true, the runtime clears any pending clarification and shows the localized unavailable-map message.
3. When `response.dashboardBlock?.kind === "Map"`, `_applyMapBlock` verifies `_isLiveDashboardTargetCurrent`, runs `readChatMap` and `AgentDashboards.canEditWorkspaceDashboard` concurrently, checks `isGenerationStale()` (confirming the chat thread or workspace has not moved to a newer turn generation) and that the same dashboard is still open in the editor after the await, and queues the unsaved Map block<sup>G6</sup> only when both checks succeed.

### 5.3 The browser data agent re-verifies map access, stops trailing tool calls, and replaces model narration with localized status copy

Unlike hosted chat<sup>G5</sup>, the Pi<sup>G10</sup> v7 agent executes `add_dashboard_block` on the browser against the user's live Supabase session. The browser is therefore responsible both for the permission checks and for stopping the remaining tool calls in a batch.

**File: `src/clients/maps/readChatMap/readChatMap.ts`**

```typescript {5,12,14-25,28-30}
export async function readChatMap(
  options: Readonly<{ workspaceId: string; mapId: string }>,
): Promise<ReadChatMapResult> {
  if (
    isDesktop() ||
    ...
  ) {
    return { kind: "unavailable" };
  }
  try {
    ...
    const datasetIds = DashboardMaps.getDatasetIdsFromLayers(mapRecord.layers);
    ...
    const readableDatasetIds = await _readReadableDatasetIds({
      workspaceId: options.workspaceId,
      datasetIds,
    });
    if (
      !DashboardMaps.isEligibleForReadableDatasets({
        datasetIds,
        readableDatasetIds,
      })
    ) {
      return { kind: "unavailable" };
    }
    ...
  } catch (error) {
    return _isAccessDeniedError(error)
      ? { kind: "unavailable" }
      : { kind: "network_error" };
  }
}
```

`readChatMap` mirrors the server eligibility rule in the browser: it queries `maps` filtered by `workspace_id` and `id`, extracts all source and boundary dataset UUIDs, verifies every dataset UUID in chunks of 100 (`DATASET_GRANT_CHUNK_SIZE`) against `datasets` with `.eq("workspace_id", workspaceId)`, and splits caught errors into `unavailable` (HTTP 401/403/404 or Postgres/PostgREST access codes `42501`, `PGRST301`, `PGRST302`, `22P02`, or an access-denied message such as `permission denied`) versus `network_error`. On desktop (`isDesktop()`), `readChatMap` immediately returns `unavailable`, matching `runDataAgentTurn` pinning desktop sessions to `data-agent-v6`.

When Pi<sup>G10</sup> v7 calls `add_dashboard_block` with a `Map` block:

- `createAddDashboardBlockTool` runs in `executionMode: "sequential"`, version-gates `Map` to `promptId === "data-agent-v7"`, and calls `host.addDashboardBlock` (`addAgentDashboardBlock`).
- `addAgentDashboardBlock` rejects offline turns immediately with `map_unavailable`, runs `readChatMap` concurrently with either `canEditWorkspaceDashboard` (when targeting `"current"` with an open editor) or `resolveAgentDashboardTarget` (for every other request, including a named dashboard), re-checks `turn.isStale()` and live `activeDashboardId` after awaiting, and returns one of `added_to_editor`, `card_shown`, `no_current`, `not_found`, `map_unavailable`, `network_error`, or `stale`.
- Any terminal Map outcome (`added_to_editor`, `card_shown`, `map_unavailable`, `network_error`, `stale`, or invalid/unsupported Map input) sets `state.shouldEndRun = true` plus its specific flag on `DataAgentRunState`. `no_current` and `not_found` do not end the run: the model reads the tool result and can ask the author which dashboard to use.

```mermaid
%%{init: {'themeVariables': {'fontSize': '14px'}, 'state': {'nodeSpacing': 70, 'rankSpacing': 60}}}%%
stateDiagram-v2
  state "batch_closed: beforeToolCall blocks every trailing tool call" as batch_closed
  [*] --> checking : model calls<br/>add_dashboard_block (Map)
  checking --> placed : added_to_editor<br/>or card_shown
  checking --> failed : map_unavailable, network_error,<br/>stale, or invalid
  checking --> run_continues : no_current<br/>or not_found
  placed --> batch_closed : mapPlacement set,<br/>shouldEndRun = true
  failed --> batch_closed : failure flag set,<br/>shouldEndRun = true
  batch_closed --> run_ended : finishTurn sees<br/>shouldEndRun = true
  run_ended --> [*] : fixed localized reply<br/>(empty if stale)<br/>replaces model prose
  run_continues --> [*] : model can ask which<br/>dashboard to use
```

> *Once a Map tool call places a block, shows a card, or fails, no later tool call in the same assistant batch can run, and a fixed reply replaces the model's own sentence. Only a dashboard that cannot be used or found leaves the run open.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **added_to_editor** | The block was queued, unsaved, in the open dashboard editor. |
> | **card_shown** | Chat showed an **Add to dashboard** confirmation card<sup>G3</sup> instead. |
> | **stale** | The chat turn was no longer current when the checks finished. |
> | **map_unavailable, network_error** | The user cannot read the map, or the connection failed during the checks. |
> | **invalid** | The Map input was malformed or not supported by this prompt version. |
> | **no_current** | The page shows no dashboard, the user cannot edit the one it shows, or the editor switched to another dashboard during the checks. |
> | **not_found** | No editable dashboard has the requested name. |
> | **mapPlacement, failure flag** | Fields on the agent's run state that record a placement, or a failure (`mapUnavailable`, `mapNetworkError`, or `isStaleRun`). |
> | **shouldEndRun** | The run-state flag that makes `finishTurn` end the agent loop. |

Because a model can emit narration before a tool call (such as "I added the map!") or emit a mixed batch (`add_dashboard_block(Map)` followed by `run_query`), two safeguards work together:

1. In `createDataAgent.ts`, `beforeToolCall` calls `_blockAfterTerminalMapOutcome(state)` before every tool call, blocking trailing calls in the same assistant batch once `isStaleRun`, `mapNetworkError`, `mapUnavailable`, or `dashboardBlock.mapPlacement` is set.
2. In `dataAgentReplyHelpers.ts`, `getDataAgentReplyTextFromMessages` returns `""` whenever the last assistant message ended on a Map tool call (placed, failed, stale, or aborted before producing a tool result), and `getDataAgentReplyFailureFromMessages` maps the tool result or run-state flag to `map_unavailable`, `map_network_error`, `map_no_current`, or `map_target_unavailable`. `dataAgentTurnHelpers._replyTextOf` then renders a localized string for each outcome (through Lingui, the app's translation library) instead of model-written text, except that a stale run gets an empty reply. The `map_no_current` and `map_target_unavailable` strings appear only when the run ended on that tool call.

## 6. Confirmation cards for dashboards not open in the editor re-check map access and save without duplicates

When Pi<sup>G10</sup> v7 targets a dashboard that is not currently open in the editor, chat renders an **Add to dashboard** confirmation card<sup>G3</sup> (pictured in §9.4). Between card creation and the user clicking **Confirm**, the map can be deleted, permissions can change, the user can open that dashboard, or a retry after a brief network failure can replay the same card. This strand narrows all four races. A revocation that lands between the last `readChatMap` check and the write is still not caught.

### 6.1 Confirmation cards fetch live map titles and re-check map and dashboard permissions on Confirm

Confirmation cards<sup>G3</sup> must display the map's readable title from Supabase rather than an unverified string from the model, and clicking **Confirm** must re-check both map readability and dashboard access before any write occurs.

```mermaid
%%{init: {'themeVariables': {'fontSize': '14px'}, 'state': {'nodeSpacing': 50, 'rankSpacing': 60}}}%%
stateDiagram-v2
  [*] --> pending : card_shown
  state pending {
    [*] --> loading : readChatMap on mount
    loading --> ready : readable map name shown
    loading --> preview_unavailable : map or layer<br/>dataset unreadable
    loading --> preview_network : transit error
  }
  pending --> confirmed : Confirm succeeds<br/>(open editor unsaved<br/>or optimistic-concurrency save)
  pending --> cancelled : Cancel clicked
  pending --> failed_retryable : network or stale<br/>edit/session conflict<br/>(Retry button shown)
  pending --> failed_terminal : unavailable or<br/>map_unavailable<br/>(Retry hidden)
  failed_retryable --> pending : Retry clicked
```

> *Confirmation cards<sup>G3</sup> keep map preview state separate from save status. Transient network errors and stale conflicts (concurrent dashboard edits or session changes) offer **Retry**; revoked dashboards (`unavailable`) and revoked maps (`map_unavailable`) terminate without **Retry**.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **card_shown** | The browser data agent targeted a dashboard that is not open in the editor, so chat showed this card. |
> | **readChatMap** | The browser check that the user can read the map and every dataset its layers use. |
> | **preview_network** | The map's details could not load because of a connection failure. |
> | **optimistic-concurrency save** | A save that goes through only if the dashboard has not changed since it was read. |
> | **unavailable, map_unavailable** | The dashboard, or the map, can no longer be used by this user. |

- `AgentDashboardMapPreview` calls `readChatMap` keyed by `${userId}:${workspace.id}:${mapId}` and renders the verified map name, `"This map is no longer available."`, or `"Couldn't load map details. Check your connection and try again."`. `AgentDashboardBlockPreview` dispatches `kind: "Map"` to it via an exhaustive `ts-pattern` match.
- `AgentDashboardPendingActions` captures `isMountedRef`, `liveIdentityRef`, and `liveEditorStateRef` in `useLiveConfirmRefs` and prevents double-submits via `isSubmittingRef`. Its `makeIsCurrent` predicate returns `false` if the card unmounts, the workspace/user/session changes, or the active open editor switches to a different dashboard mid-request.
- `confirmAgentDashboardCard` handles both destinations:
  - **Target dashboard is open in the editor:** `_confirmMapIntoOpenEditor` runs `readChatMap` and `AgentDashboards.canEditWorkspaceDashboard` in parallel, checks `isCurrent()` and `liveEditor.activeDashboardId === dashboard.id`, scans the live Puck<sup>G12</sup> document for the card's deterministic Map block<sup>G6</sup> ID, and queues the block unsaved only when absent.
  - **Target dashboard is closed:** `confirmAgentDashboardCard` delegates to `AgentDashboards.appendBlockToDashboard` with `cardId` and `isCurrent`, mapping `map_unavailable` to `{ status: "failed", reason: "map_unavailable" }`, for which `AgentDashboardFailedMessage` shows localized revocation copy and `AgentDashboardStatusActions` hides **Retry**.

### 6.2 Deterministic block IDs and recursive document scans prevent duplicate Map blocks across retries and nested containers

If a save succeeds on the server after a client timeout, or if a user drags a queued Map block<sup>G6</sup> into a nested Puck<sup>G12</sup> Column or Card container before a retry runs, checking only top-level `content` or generating a fresh random block ID would insert a duplicate Map block.

**File: `src/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/inspectDocumentForMapCardHelpers.ts`**

```typescript {13-23}
export function inspectDocumentForMapCard(
  options: Readonly<{
    document: unknown;
    blockId: string;
    mapId: string;
  }>,
): MapCardDocumentScan {
  if (!isPlainObject(options.document)) {
    return "absent";
  }
  let matched = false;
  let collided = false;
  traverse(options.document, (node) => {
    if (collided || !_isPuckBlockWithId({ node, blockId: options.blockId })) {
      return;
    }
    const block = node as { type: string; props: Record<string, unknown> };
    matched = true;
    if (block.type !== "Map" || block.props["mapId"] !== options.mapId) {
      collided = true;
    }
  });
  return collided ? "collision" : matched ? "already_saved" : "absent";
}
```

Four cooperating units enforce idempotency across both editor and closed-dashboard saves:

1. `makeMapBlockIdFromCardId` validates `cardId` against `/^[A-Za-z0-9_-]{1,128}$/` and returns `Map-card-${cardId}` (returning `undefined` for malformed IDs, which aborts placement as `unavailable`).
2. `makePendingMapBlockFromMapId` constructs a Puck<sup>G12</sup> `Map` item using `DEFAULT_MAP_PBLOCK_SETTINGS` (matching manual Map embedding) with the caller-supplied `blockId` and Zod-validated `AvaMap.Id`.
3. In `AgentDashboards._trySave`, after `upgradeAvaPageData` normalizes the saved dashboard payload and before `DashboardColumnBindingPreparation.prepareDocument` binds chart settings to query column IDs, `_scanBeforePrepare` runs `inspectDocumentForMapCard` over the normalized document:
   - `"collision"` (same `blockId`, different type or `mapId`) aborts with `{ kind: "unavailable" }`.
   - `"already_saved"` re-verifies map access via `_verifyMapAccess` and, if that passes, returns `{ kind: "saved" }` without rewriting the row.
   - `"absent"` appends the block, runs `DashboardColumnBindingPreparation.prepareDocument`, checks `isCurrent()` and `_verifyMapAccess` after preparation (so a revocation during async binding preparation is caught), and commits with `updateDashboardRowIfUnchanged` (retrying once on concurrent modification).
4. `DashboardEditorStateManager` now calls `hasBlockIdInDocument` (which also uses recursive `traverse`) in three places: `_mergePendingBlocks` runs it alongside the top-level `_contentHasBlockId` check, `queuePendingBlock` gains it as a new check, and `updateEditorData` uses it in place of `_contentHasBlockId`. As a result, Map blocks<sup>G6</sup> nested inside Puck<sup>G12</sup> container slots or zones are recognized when flushing buffered blocks on editor mount, queueing new blocks, or dropping already-mounted blocks from `pendingBlocks` so they cannot reappear on remount.

**Worked example.** Card `c1` offers map `m1` for a closed dashboard, so its block ID is always `Map-card-c1`:

1. The author clicks **Confirm**. The scan finds no `Map-card-c1` and returns `"absent"`, so the block is appended and saved. The response is lost on the way back, and the card shows **Retry**.
2. In another tab, the author drags the new block into a Column container and saves.
3. The author clicks **Retry**, which brings back the **Confirm** button, and clicks **Confirm** again. A check of top-level `content` alone would miss the moved block and add a second one. The recursive scan finds `Map-card-c1` inside the container with `mapId` `m1` and returns `"already_saved"`, so the card reports success and writes nothing.

If the block with ID `Map-card-c1` held map `m2` instead, the scan would return `"collision"` and the save would stop as `unavailable`.

## 7. Linking from chat to Maps preselects the dataset without creating a map on page load

When no saved map matches a dataset, chat directs the author to create one in **Maps** first. This strand ensures the link preserves unsaved dashboard edits and that navigating to or reloading the Maps page never inserts a map row until the user explicitly clicks the creation button. The link and the button are pictured in §9.2 and §9.3.

### 7.1 Opening canonical Maps links in a separate tab without altering other Markdown links

The handoff starts with the link in the chat reply, which must open without replacing the dashboard editor tab.

**File: `src/components/ChatPanel/ChatThread/MarkdownTextPart/MarkdownTextPart.tsx`**

```tsx {4-13}
const markdownComponents = memoizeMarkdownComponents({
  ...
  a: ({ href, ...props }) => {
    const isProtectedMapsLink =
      typeof href === "string" && DashboardMaps.isHref(href);
    return (
      <a
        {...props}
        href={href}
        {...(isProtectedMapsLink
          ? { target: "_blank", rel: "noopener noreferrer" }
          : {})}
      />
    );
  },
  ...
});
```

`MarkdownTextPart` checks every anchor's `href` with `DashboardMaps.isHref`. Only canonical root-relative `/<workspaceSlug>/map?datasetId=<uuid>` links receive `target="_blank"` and `rel="noopener noreferrer"`. Opening the link leaves the dashboard editor tab open with its unsaved changes intact and prevents the new tab from accessing `window.opener`, while every other Markdown link keeps its existing same-tab behavior.

### 7.2 Resolving `?datasetId` on the Maps list and creating a one-layer map only on click

Once the link opens, the Maps page reads the dataset ID from the URL and waits for a click before it creates anything. The `/_auth/$workspaceSlug/map/` route parses search parameters with `MapDatasetSearch` (`z.object({ datasetId: z.uuid().optional().catch(undefined) })`), turning malformed or missing values into `undefined` without breaking navigation. `MapListView` retains its existing `useHasPermission("gis__can_manage_maps")` check and forwards `datasetId` only to `CreateMapButton`.

```mermaid
%%{init: {'state': {'nodeSpacing': 200, 'rankSpacing': 75}}}%%
stateDiagram-v2
  [*] --> resolving : valid UUID datasetId in URL
  [*] --> ordinary : no valid datasetId
  resolving --> ordinary : missing, cross-workspace,<br/>or unreadable (New map)
  resolving --> preselected : readable dataset found<br/>(New map with Name)
  preselected --> verifying : manager clicks button
  verifying --> inserting : fresh fetch succeeds and<br/>context snapshot current
  verifying --> ordinary : dataset cannot<br/>be read (no insert)
  verifying --> [*] : workspace, user,<br/>or datasetId changed,<br/>or page left (aborted)
  ordinary --> inserting : manager clicks New map
  inserting --> editor : one AvaMap inserted,<br/>snapshot still current
```

> *Opening or reloading `/<workspaceSlug>/map?datasetId=<uuid>` performs only a read query. A map row is created only after a click. If a preselected dataset can no longer be read at that click, nothing is created and the button returns to **New map**.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **ordinary** | The button reads **New map**, with no dataset preselected. |
> | **resolving** | The page is reading the dataset named in the URL, and the button is disabled. |
> | **preselected** | The button reads **New map with** and the dataset's name. |
> | **verifying, inserting** | After the click, the page re-reads a preselected dataset, then saves the new map. |
> | **manager** | A user with map-management permission. |
> | **snapshot** | The workspace, user, and dataset ID recorded when the user clicked. |
> | **AvaMap** | One saved map, stored as a row of the `maps` table. |
> | **editor** | The map editor page, opened on the new map. |

- Inside `CreateMapButton.tsx`, `usePreselectedDataset` fetches the dataset with `where: { workspace_id: { eq: workspaceId }, id: { eq: validDatasetId } }` and `staleTime: 0`. While resolving (`isLoading || queryResult.isFetching`), the button is disabled so the user cannot accidentally trigger an empty map creation before resolution completes.
- If the dataset is missing, belongs to another workspace, or fails to load, `_fetchPreselectedDataset` returns `null` and the button shows the ordinary **New map** label without exposing whether the dataset ID exists. The query caches that `null`, so when a later refetch cannot read the dataset, its name disappears from the button. Returning `undefined` would not work, because React Query does not cache it and would keep the previous dataset.
- On click, `useCreateMapAction` ignores duplicate clicks via `isSubmittingRef` and captures a `CreateMapContextSnapshot` (`workspaceSlug`, `workspaceId`, `validDatasetId`, `userProfile`). It passes the snapshot to `_runCreateMapFlow`, which re-fetches the preselected dataset via `_getDatasetForInsert`, checks `_isSnapshotCurrent`, builds a single-layer config via `AvaMapConfig.withLayerAdded` + `MapLayer.fromDataSource`, inserts one `AvaMap`, and navigates to the map editor only if the snapshot is still current and `createdMap.workspaceId === started.workspaceId`.
- If that re-fetch cannot read the dataset, because access was revoked, the dataset is gone, or the request failed, and the snapshot is still current, `_getDatasetForInsert` writes `null` to the cached query and stops: no map is inserted and the page does not change. The button now reads **New map**, so creating an empty map takes another deliberate click.

## 8. Offline chat routes map requests and follow-ups to reconnect guidance without offering dashboard tools

Offline chat<sup>G8</sup> runs small local models via WebLLM and cannot count on a live Supabase session to verify saved-map RLS<sup>G14</sup> permissions. This strand routes map requests and follow-ups to plain-text reconnect guidance with canonical Maps links and prevents the local model from calling `add_dashboard_block`.

### 8.1 Replacing @ mention chips with placeholders before classifying English and Spanish map requests

Raw chat messages contain serialized mention tokens (`ChatMentionToken`), injected context blocks (`<current_page>`, `<attached>`, `<mentioned>`), and conversation recaps<sup>G13</sup> (the earlier messages, prepended in full when an agent session is rebuilt). Running map-intent regexes directly on raw or expanded text fails in two ways: a dataset named `"Road Map"` would trigger map mode on a data query, while a map mention chip<sup>G7</sup> formatted as a saved name without the word "map" (such as `"Requests Origins"`) would lose its map intent.

**File: `src/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/makeDataAgentAskOptionsFromTurn.ts`**

```typescript {13-27}
function _neutralizeMentionsForIntent(options: {
  rawContent: string;
  turn: Readonly<DataAgentTurnOptions>;
  inputs: MentionResolverInputs | undefined;
}): string | undefined {
  const segments = ChatMentionToken.parse(options.rawContent);
  ...
  return segments
    .map((segment) => {
      if (segment.kind === "text") {
        return segment.text;
      }
      if (segment.ref.gadgetType === "map") {
        // Keep the parsed map type solely as an offline intent signal for
        // reconnect guidance even when lookup is unavailable.
        return " a map ";
      }
      if (
        _isResolvedDashboardMention({
          ref: segment.ref,
          turn: options.turn,
          inputs: options.inputs,
        })
      ) {
        return ` ${DASHBOARD_MENTION_PLACEHOLDER} `;
      }
      return ` ${OTHER_MENTION_PLACEHOLDER} `;
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}
```

`makeDataAgentAskOptionsFromTurn` constructs `DataAgentAskOptions` separately from the prompt text so offline classification sees clean user-turn intent:

- A `map` mention chip<sup>G7</sup> becomes `" a map "` (preserving map intent even when lookup is unavailable).
- A resolved `dashboard` mention chip<sup>G7</sup> becomes `<dashboard-mention>`, allowing anaphoric follow-ups such as `"add it to @Sales"` or `"ponlo en @Ventas"` to match `ENGLISH_DASHBOARD_DEST_PATTERN` and `SPANISH_DASHBOARD_DEST_PATTERN`.
- Any other mention (such as a dataset whose name contains the word `"map"`) becomes `<mention>`, preventing false positives.
- `_allowDatasetMention` sets `allowDatasetMention: false` when a turn contains multiple mentions or a mention that is not a known workspace dataset, stopping unrelated chips from matching bare dataset-selection follow-ups.

`classifyOfflineMessageHelpers.ts` then classifies messages without calling the local router model whenever rules settle them:

1. `isOfflineMapRequest` needs a standalone map word, then applies its checks in order. Visualization phrasing (`"on a map"`, `"en un mapa"`) returns `true`. A table or field reference (`"map column"`, `"by map"`, `"columna de mapa"`) returns `false`, even inside an action phrase such as `"show the map column"`. Saved-map or action phrasing (`"add a map"`, `"añade un mapa"`) returns `true`. Any other map word counts as a map request unless the message is a row or metric query (`"how many"`, `"count"`, `"cuántos"`).
2. `isOfflineMapFollowUp` stays in map mode for bare or wrapped dataset selections (matching `@"Dataset"`, normalized names, or stems longer than 2 characters, when no `?` appears outside chips and `allowDatasetMention` is not `false`), English anaphoric confirmations (`"yes, add it to <dashboard-mention>"`), Spanish enclitic confirmations (`"sí, añádelo al <dashboard-mention>"`), and standalone confirmations (`"sí"`, `"yes, the first one"`). Unless the message only picks a dataset by mention, a non-map block<sup>G6</sup> word (`NON_MAP_BLOCK_PATTERN`, such as `"chart"`, `"heading"`, `"tabla"`) exits map mode. An ordinary data query word (`isOfflineDataQueryMessage`) exits it only when no confirmation pattern matched.

**Worked example.** Consider an offline conversation with dataset `"Requests"` and dashboard `"Sales"`, in which the author asks for a map, confirms it, and then asks for a bar chart:

1. Turn 1: `"¿Y un mapa de @\"Requests\"?"` -> `latestIntentText` is `"¿Y un mapa de <mention> ?"`. `isOfflineMapRequest` matches `EXPLICIT_MAP_INTENT_PATTERN` (`"un mapa"`) -> `isMapRequest = true`, `route = "chat"`.
2. Turn 2: `"Sí, añádelo al @\"Sales\""` -> `latestIntentText` is `"Sí, añádelo al <dashboard-mention>"`. `previousWasMap` is `true`, and `SPANISH_MAP_FOLLOW_UP_PATTERN` matches `"Sí, añádelo al <dashboard-mention>"` -> stays in map mode (`isMapRequest = true`).
3. Turn 3: `"Agrega un gráfico de barras al @\"Sales\""` -> `latestIntentText` is `"Agrega un gráfico de barras al <dashboard-mention>"`. `NON_MAP_BLOCK_PATTERN` matches `"gráfico"` -> `isOfflineMapFollowUp` returns `false`, exiting map mode and routing back to `"data"` with `add_dashboard_block` re-enabled.

### 8.2 Recovering map mode across mode switches and disabling dashboard tools on offline map turns

When a user switches from offline mode<sup>G8</sup> to online mode and back within the same chat thread, the cached offline `DataAgentConversation` has missed the intervening online turns.

- `hasSkippedAgentTurns` in `getAgentTurnKindHelpers.ts` counts trailing user messages after `lastAsk.messageCount`, ignoring hidden view-change messages<sup>G15</sup> recorded when the user navigates between app views; if more than one user turn elapsed, `resolveTurnConversation` drops and rebuilds the offline conversation so `isNew` is `true`.
- On a rebuilt conversation, `makeDataAgentAskOptionsFromTurn` populates `priorUserTurns` (one entry per earlier user message with its neutralized `intentText` and `allowDatasetMention`). `prepareOfflineQuestion`'s `_wasPriorHistoryInMapMode` folds `priorUserTurns` in order so follow-ups immediately after a mode switch inherit map mode accurately without reading assistant recap<sup>G13</sup> text.
- On any offline map turn (`session.isMapRequest === true`):
  - `_routeQuestion` forces `session.route.current = "chat"` without calling the local router LLM.
  - `createOfflineDataAgent` sets `shouldOfferDashboardTool: () => session.hasDashboardContext && !session.isMapRequest`, hiding `add_dashboard_block` completely from the local model's tool list while `isReplyAllowed` allows a plain-text reply directly (in normal offline data mode, the local action schema requires a tool call before replying).
  - `applyOfflineTurnInstructions` swaps in `OFFLINE_MAP_BASE_INSTRUCTIONS` (explaining saved-map support and the need to reconnect without inventing lists or URLs) plus `makeOfflineMapLinksSectionFromDatasets`, which formats canonical `/<workspaceSlug>/map?datasetId=<uuid>` links from `runOfflineDataAgentTurn`'s trusted `workspaceSlug`.

```mermaid
%%{init: {'themeVariables': {'fontSize': '14px'}, 'state': {'nodeSpacing': 160, 'rankSpacing': 80}}}%%
stateDiagram-v2
  state "replay priorUserTurns to find the current mode" as replaying
  state "normal offline chat<br/>(add_dashboard_block<br/>can be offered)" as normal
  state "map mode<br/>(reconnect guidance,<br/>no dashboard tool)" as map_mode
  [*] --> replaying : new conversation, or<br/>hasSkippedAgentTurns<br/>is true
  replaying --> normal : message is not<br/>about a map
  replaying --> map_mode : map request, or<br/>follow-up to one
  normal --> map_mode : isOfflineMapRequest<br/>is true
  map_mode --> normal : neither map check<br/>is true
```

> *Offline chat<sup>G8</sup> stays in map mode only while each new message is a map request or a follow-up to one. After online turns, the mode is worked out again from the author's earlier messages.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **isOfflineMapRequest** | The first map check: the message asks for a map. |
> | **follow-up (isOfflineMapFollowUp)** | The second map check, used only in map mode: the message continues a map request, such as `"sí"` or a dataset name. |
> | **hasSkippedAgentTurns** | True when the author sent messages online since the last offline turn. |
> | **priorUserTurns** | The author's earlier messages, checked in order. The first message in a thread has none. |
> | **add_dashboard_block** | The tool call that asks to place a block on a dashboard. |

## 9. Interface changes

This section shows the four user-visible surfaces added or updated by this branch, captured in headless Chromium against the local app with mocked chat and data responses.

### 9.1 Dashboard chat saved-map offer and unsaved Map block placement

![Dashboard editor with the Ask Avandar drawer open on the right showing a Spanish saved-map offer, a Spanish confirmation reply adding the map unsaved, an embedded Map block on the Puck canvas whose map is still loading, and the Save button (Guardar) in the editor toolbar](2026-12-22_dashboard-map-chat-assets/01-saved-map-dashboard-chat.png)

> *Asking for a map in Spanish inside the dashboard editor produces a localized offer naming the readable saved map; confirming appends one unsaved Map block<sup>G6</sup> onto the Puck<sup>G12</sup> canvas without persisting to Supabase until **Save** is clicked.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | Saved-map offer in the **Ask Avandar** chat drawer naming `Requests Origins` in Spanish. |
> | **B** | Localized unsaved placement confirmation message rendered after `readChatMap` and dashboard editability checks succeed. |
> | **C** | Spanish note under the new **Map** block, saying that dashboard filters do not apply to this map yet. The map itself, above the note, is still loading in this capture. |
> | **D** | Dashboard editor **Save** button (labeled **Guardar** in Spanish); the database row stays unchanged until the author saves. |

### 9.2 Chat link to Maps when no saved map matches a dataset

This is the chat link that §7.1 opens in a new tab.

![Ask Avandar chat drawer showing a user request for a dataset with no saved map and an assistant reply containing a Markdown link labeled Maps](2026-12-22_dashboard-map-chat-assets/02-no-match-maps-handoff-link.png)

> *When no saved map matches the dataset, chat explains that a map must be created in **Maps** first and renders a canonical `/<workspaceSlug>/map?datasetId=<uuid>` link with `target="_blank"` and `rel="noopener noreferrer"` so clicking it keeps unsaved dashboard edits open.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | User request asking for a map of a dataset without a saved map. |
> | **B** | Protected **Maps** Markdown link matched by `DashboardMaps.isHref`. |

### 9.3 Dataset-preselected creation action on the Maps list

This is the Maps toolbar button described in §7.2, first with a dataset preselected and then without one.

![Maps page showing the Maps title, and the toolbar button labeled New map with Requests](2026-12-22_dashboard-map-chat-assets/03-maps-preselected-create-button.png)

> *Opening `/<workspaceSlug>/map?datasetId=<uuid>` resolves the readable dataset and updates the toolbar button to **New map with Requests** with zero database writes on load or reload.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | **Maps** page title in the view header. |
> | **B** | Preselected **New map with Requests** creation button; clicking it creates one map with one layer bound to `Requests`. |

![Maps page toolbar showing the ordinary New map button](2026-12-22_dashboard-map-chat-assets/06-maps-ordinary-create-button.png)

> *Without a valid, readable `datasetId` in the URL, the same button keeps its ordinary **New map** label.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | Ordinary **New map** button, with no dataset preselected. |

### 9.4 Saved-map confirmation card for a dashboard not open in the editor

This is the confirmation card<sup>G3</sup> described in §6, first waiting for **Confirm** and then showing each of three errors.

![Ask Avandar chat drawer on the Data Explorer showing an Add to dashboard confirmation card with a Map label, the verified map name Requests Origins, the target dashboard Regional Overview, and Confirm and Cancel buttons](2026-12-22_dashboard-map-chat-assets/04-map-confirmation-card.png)

> *When the Pi<sup>G10</sup> v7 agent targets a dashboard not currently open in the editor, the **Add to dashboard** card fetches the saved map name live through `readChatMap` and waits for explicit confirmation before writing.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | **Add to dashboard** confirmation card<sup>G3</sup> header (`AgentDashboardBlockPart`). |
> | **B** | Verified saved map title rendered by `AgentDashboardMapPreview` after live `readChatMap` resolution. |
> | **C** | **Confirm** button. It writes only if the workspace, user, chat session, and dashboard open in the editor have not changed since the click, and reuses the card's own Map block<sup>G6</sup> ID so a retry adds no second block. |

![Cropped Add to dashboard confirmation card showing the message Couldn't load map details above the dashboard name Regional Overview, with Confirm and Cancel buttons](2026-12-22_dashboard-map-chat-assets/08-map-confirmation-card-load-error.png)

> *When the map's details cannot load because of a connection failure, the card shows `"Couldn't load map details. Check your connection and try again."` in place of the map name.*

![Cropped Add to dashboard confirmation card showing Map, Requests Origins, the message Couldn't save, and a Retry button](2026-12-22_dashboard-map-chat-assets/07-map-confirmation-card-retry.png)

> *When **Confirm** fails because of the connection, the card keeps the map name and offers **Retry**.*

![Cropped Add to dashboard confirmation card showing Map, Requests Origins, and the failure message This map is no longer available with no Retry button](2026-12-22_dashboard-map-chat-assets/05-map-confirmation-card-unavailable.png)

> *When the saved map or any of its layer datasets is revoked before **Confirm**, `confirmAgentDashboardCard` records `map_unavailable`, and the card shows `"This map is no longer available."` with no **Retry** button.*

## 10. Decisions

- **Both online chat runtimes support saved maps, using a new v7 prompt and tool schema for the web browser agent while pinning desktop builds to v6.** Rejected changing only the default prompt (which would leave chat with no tool that can insert a map and give Pi<sup>G10</sup> users different answers) and modifying `data-agent-v6` in place (which would break already-open browser tabs and desktop sessions where `readChatMap` returns `unavailable`). Reverse the desktop pin if desktop gains online map reads; retire `v6` once no older clients remain active.
- **When no saved map matches the requested dataset, chat links to the Maps page with `?datasetId=<uuid>` rather than creating a map from chat or on page load.** Rejected adding a chat map-creation tool (which would duplicate the Maps editor and give chat persistent write side effects) and rejected creating a map on page load (so refreshes, shared URLs, and React StrictMode remounts remain side-effect-free). Reverse only if Avandar introduces a non-persisting draft map preview workflow.
- **Saved-map discovery returns `status: "unavailable"` instead of a partial map list when the maps overflow the scan, count, or JSON limits, and excludes maps with any unreadable source or boundary dataset.** Rejected returning truncated map lists (which would lead the model to falsely tell the user no saved map exists) and rejected surfacing maps whose boundary join<sup>G1</sup> dataset is unreadable (which `MapViewer` cannot render). Reverse the full-catalog cap if workspace map search moves to a dedicated server-side search tool.
- **Every Map placement and confirmation re-checks access to the map and the target dashboard in the browser, and hosted chat<sup>G5</sup> also checks the map ID against a server allowlist.** Rejected trusting model-supplied map IDs, browser-submitted lists, or cached confirmation cards<sup>G3</sup> because map or dataset permissions can be revoked between offer and confirmation. Not reversible under Avandar's RLS<sup>G14</sup> security model.
- **Map confirmation cards<sup>G3</sup> assign a deterministic block ID per card and scan nested dashboard containers before saving so retries never insert duplicate Map blocks<sup>G6</sup>.** Rejected generating a fresh random UUID per confirm or retry (which duplicates the Map block when a save under optimistic concurrency<sup>G9</sup> reached the server but looked failed in the browser, and the user clicks **Retry**) and rejected top-level-only `content` scans (which miss blocks moved into nested columns or cards). Reverse only if dashboard persistence gains transactional server-side idempotency keys.
- **Once a browser-agent Map tool call finishes or fails, except when the open dashboard cannot be used or the named one cannot be found, the runtime blocks any remaining tool calls in the same assistant turn and replaces model-written prose with localized status copy.** Rejected allowing mixed batches (`add_dashboard_block(Map)` followed by `run_query`) to keep running after a Map call settled or failed, and rejected displaying unverified model narration claiming placement succeeded. Reverse the `beforeToolCall` guard if Pi's<sup>G10</sup> agent loop natively aborts remaining tool calls in a batch when a tool returns `terminate: true`.
- **Offline chat<sup>G8</sup> replaces `@` mention chips<sup>G7</sup> with neutral placeholders before keyword routing and removes the dashboard-block tool on offline map turns.** Rejected matching raw text (where dataset names containing `"map"` falsely trigger map mode and map chips whose saved name lacks the word "map" lose map intent) and rejected relying on system-prompt wording alone to keep small local models from calling `add_dashboard_block` offline. Reverse if offline mode gains local map catalogs and reliable tool restraint.

## 11. Deliberately not handled

- **Field-like words immediately after a map mention chip<sup>G7</sup> offline (AVA-956):** When an offline message puts a field word directly after a map mention (for example, `@"Origins Map" column`), replacing the chip with `" a map "` produces `"a map column"`, which `TABLE_OR_FIELD_MAP_PATTERN` treats as a column reference rather than a map request; AVA-956 tracks this edge case, which comes with the offline map routing added here.
- **Database schema or RLS<sup>G14</sup> policy migrations:** No tables, columns, or Supabase migrations were added or modified.
- **Bulk geocoding of address-only datasets:** Chat informs the author when only address columns appear and notes bulk geocoding as a future capability without promising it runs today.
- **New map renderer or automatic dashboard saving:** Chat reuses the existing Puck<sup>G12</sup> `Map` block with `DEFAULT_MAP_PBLOCK_SETTINGS` and leaves open-editor insertions unsaved until the author clicks **Save**.
- **Desktop online saved-map discovery:** Desktop builds intentionally omit `supportsDashboardMaps` and pin Pi<sup>G10</sup> to `data-agent-v6` because `readChatMap` returns `unavailable` on desktop.

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Use the local Supabase stack that is already running, with the standard seed data. This branch changes no migration, schema, storage, config, or seed file, so do not run `ava supabase switch` or `pnpm db:reset` for it (`docs/rules/local-supabase.md`).

2. Start the development server, open the printed URL, and sign in with `TEST_USER_EMAIL` and `TEST_USER_PASSWORD` defined in `seed/SeedData.ts` for workspace `avandar-labs`:

   ```sh
   pnpm dev
   ```

3. Open `/avandar-labs/data-manager/data-import`, import `tests/data/small-california-covid-sample/small-california-covid-sample.csv`, and click **Save Dataset**.
4. Open `/avandar-labs/map`, click **New map**, add a layer backed by that dataset, rename the map to `California COVID`, and save it.
5. Open `/avandar-labs/dashboards`, create or open a dashboard in the editor, open the **Ask Avandar** chat drawer, and send:

   > ¿Y un mapa de los casos de COVID en California?

   - **Before this change:** Chat could not list readable saved maps or embed a Map block<sup>G6</sup> on the dashboard.
   - **Now:** Chat replies in Spanish naming `California COVID` and offers to add it without inserting it yet.
6. Reply with confirmation:

   > Sí, añádelo

   Verify one unsaved **Map** block appears on the dashboard canvas, chat confirms the map was added unsaved, and reloading before clicking **Save** does not persist the block.
7. Import a second CSV dataset with no saved map, ask chat for a map of that dataset, and verify chat returns a `/avandar-labs/map?datasetId=<uuid>` **Maps** link.
8. Click the **Maps** link. Verify the dashboard tab stays open at the same URL, the new tab opens `/avandar-labs/map?datasetId=<uuid>`, and reloading the new tab creates zero maps.
9. Verify the toolbar button reads **New map with** `<dataset name>`. Click it once and verify it creates one map with one layer bound to that dataset and opens its editor.
10. Turn on the browser data agent for this browser by running this in the developer console, then open `/avandar-labs/data-explorer` with no dashboard open in the editor:

    ```js
    localStorage.setItem("avandar:data-agent", "on");
    ```

    Ask chat to add `California COVID` to the step 5 dashboard by name. Verify an **Add to dashboard** card shows the map's name, click **Confirm**, and verify the saved dashboard has one new **Map** block. Then run `localStorage.removeItem("avandar:data-agent")`.
11. Offline reconnect guidance, Pi<sup>G10</sup> v7/v6 schema gating, the server's rejection of a Map block<sup>G6</sup> when it has no allowlist, nested-document Map card idempotency, and the button's fallback to **New map** when a preselected dataset is revoked have focused automated tests:

    ```sh
    pnpm test:frontend shared/agent/dashboardMaps/DashboardMaps/__tests__/DashboardMaps.test.ts shared/agent/dataAgent/dataAgentTools.test.ts supabase/functions/chat/PostChatMessages/parsing/parseOpenRouterResponse.test.ts src/clients/maps/readChatMap/readChatMap.test.ts src/clients/dashboards/AgentDashboards/__tests__/AgentDashboards.mapIdempotency.test.ts src/views/GisApp/MapListView/CreateMapButton/__tests__/CreateMapButton.test.tsx src/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.mapOutcomes.test.ts src/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.agentAndRouting.integration.test.ts src/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.mapIntentAndRecap.integration.test.ts
    ```

12. Run the two dashboard map chat Playwright specs one at a time (never the whole E2E suite):

    ```sh
    pnpm test:e2e dashboard-chat-saved-map.spec.ts
    ```

    ```sh
    pnpm test:e2e dashboard-chat-maps-handoff.spec.ts
    ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Boundary join | A map layer configuration that joins dataset rows or aggregates points onto geographic polygons stored in a separate boundary dataset (`joinToBoundaries` or `aggregatePointsToBoundaries`). A map with a boundary join is offered in chat only when the signed-in user can read both the source dataset and the boundary dataset. |
| **G2** Case Manager | Avandar's case-design and ontology-designer workspace mode, which uses case-design chat tools rather than dashboard blocks. Saved-map discovery is skipped in Case Manager sessions. |
| **G3** Confirmation card | An interactive **Add to dashboard** card shown in the **Ask Avandar** chat thread when the browser data agent proposes adding a block to a dashboard not currently open in the editor. No database write happens until the user clicks **Confirm**. |
| **G4** Data Explorer | The workspace view where users run SQL queries and build charts against datasets. Saved Map blocks<sup>G6</sup> cannot be placed in Data Explorer because maps can only be embedded on dashboards. |
| **G5** Hosted chat | Avandar's server-driven web chat runtime (`PostChatMessages`), where a Supabase Edge function loads workspace context, calls OpenRouter, and returns the validated reply or block to the browser. |
| **G6** Map block | A dashboard block type (`MapPBlock`) that embeds a saved workspace map (`AvaMap`) inside a dashboard page using `MapViewer`. |
| **G7** Mention chip | An inline `@` reference (`ChatMentionToken`) to a workspace item, such as a dataset, dashboard, chart, or map, inside a chat message. Before running keyword routing, offline chat<sup>G8</sup> replaces a map chip with the words "a map" and every other chip with a neutral placeholder, so dataset names containing the word "map" do not trigger map mode. |
| **G8** Offline mode (offline chat) | Avandar's local browser chat runtime powered by WebLLM, which does not rely on a live Supabase session. Because it cannot verify current workspace permissions, it routes map requests to plain-text reconnect guidance instead of placing Map blocks<sup>G6</sup>. |
| **G9** Optimistic concurrency | A conditional database update (`updateDashboardRowIfUnchanged`) that saves a dashboard row only if it has not changed since it was read, preventing one save from overwriting a concurrent edit. |
| **G10** Pi | Avandar's browser-side data agent runtime built on the Pi agent loop (`@earendil-works/pi-agent-core`), whose system prompt and tool schemas are versioned (`data-agent-v6`, `data-agent-v7`) so older tabs and desktop builds remain compatible. |
| **G11** Privacy placeholder | A temporary token substituted for sensitive values before text is sent to a hosted model and restored in the browser: `createPlaceholderRestoringHost` restores queries and blocks, and `unmaskReplyText` restores the reply text. |
| **G12** Puck | The visual page-builder library behind Avandar's dashboard editor, which stores a dashboard layout as a tree of blocks, nested containers (columns or cards), and slots or zones. |
| **G13** Recap | The earlier messages of a thread, prepended in full, with private values masked for hosted models, to the next question when a chat agent conversation is rebuilt (such as after a reload or mode switch) so the model keeps the conversation context. |
| **G14** RLS (row-level security) | Postgres access policies enforced by Supabase on every query under the signed-in user's session, ensuring a user can only read maps, datasets, and dashboards they have permission to access. |
| **G15** View-change message | A hidden internal message recorded in a chat thread when the user navigates to another view in Avandar, ignored when counting user turns or classifying follow-ups. |

</small>
