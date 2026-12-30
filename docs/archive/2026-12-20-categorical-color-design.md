# Categorical Color Classification for Map Layers (AVA-879)

## Intent & Problem

Today, choosing **Categories** in the GIS layer classification editor is broken for point layers (and incomplete for all layers):

1. Switching `Color mode` to **Categories** picks the first numeric column (`getNumericLayerColumns(layer)[0]`), which on a lat/lng point layer is `latitude`. Because `makeFeatureCollectionFromRows` strips bound coordinate columns from `feature.properties`, every feature reads `undefined`, turns grey (`Not reported`), and produces four blank `Other 0` legend rows from three hardcoded empty placeholder categories.
2. `CategoricalControls` offers no column picker and forces users to type raw category values from memory into three empty text inputs.
3. Persisted map config validation (`AvaMapConfigV2Schema`, reused through V8) enforces `.max(3)` on `categories`, blocking saving ~10 categories.
4. Both `MapLayer.toPropertyColumnNames` and `compileGeometryColumnQuery` drop the color value column when `popup.columnIds !== "all"` (including `jitter` sensitivity), silently breaking classified rendering.
5. No reusable distinct-value + count query helper exists for layer sources.

**Why this matters:** Field teams (such as Fundación Oli) need to color point, line, and polygon layers by categorical text columns (facility type, district, status, risk tier) in one click, see real category names and counts in the editor and legend, and customize legend labels or colors without typing values from memory.

## Goals, Non-Goals, & Anti-Goals

### Goals

- Choosing **Categories** shows a **Column** picker with text columns listed first (excluding list columns and bound location/geometry columns).
- Switching into **Categories** defaults to the lowest-cardinality eligible text column (preferring columns with `>= 2` distinct values over constant 1-value or empty 0-value columns; falling back to 1-value text, first text, or lowest-cardinality non-text column when no text column exists).
- Auto-populate the editor with up to 10 distinct non-null, non-empty values ordered by count descending (ties alphabetical ascending), assigning each a color from a 10-color colorblind-safe qualitative palette. Values beyond the top 10 group into **Other**.
- Display real counts next to each category in the editor and in the map legend. Omit the `Other` row from the map legend and PDF export when zero features fall into `Other`.
- Let the user rename any category's legend label (including `Other`) and change its color via a swatch popover, without altering the underlying matched raw `value` and without ever typing raw category values from memory.
- Lift the persisted `AvaMapConfig` category limit cleanly via a versioned schema (`V9`) so existing V1-V8 configs migrate cleanly and saved maps with up to 20 categories round-trip without error.
- Retain the classified color column in feature properties across `latLngColumns`, `geometryColumn` (point, line, polygon), restricted popups (`popup.columnIds !== "all"`), `jitter` sensitivity, auto-clustered circle layers, DuckDB-aggregated point layers, and PDF export.
- Build the DuckDB distinct-values + count query as a general `QueryDataSource`-level client module (`src/clients/queries/ColumnDistinctValues/`) designed for direct reuse by `FilterSection` / `QueryFiltersField` (and `DisputedValuesInput`).

### Non-Goals

- Wiring the distinct-values picker UI into `FilterSection` / `QueryFiltersField` or `DisputedValuesInput` in this issue (only design and ship the reusable query module and hooks so those consumers can adopt it directly).
- Adding drag-to-reorder, manual add/delete of arbitrary category rows, or multi-palette selector UI for categorical colors.
- Changing `Graduated` mode's default numeric column selection (`getNumericLayerColumns`) or `areaAggregation` choropleth/hex-bin value binding.
- Modifying Supabase database tables or migrations (`maps.config` is `jsonb` validated in TypeScript by `AvaMapConfigSchema`).

### Anti-Goals

- Never clobber `layer.geoBinding` or remove bound geometry/lat/lng columns from `layer.source.queryColumns` when switching color mode or categorical column (preserve compatibility with `AVA-876`).
- Never overwrite an already-saved categorical layer's configured categories, custom labels, or custom colors when reopening the classification editor or reloading the map.
- Never allow stale async DuckDB responses (after fast column switching or layer switching) to overwrite the currently selected column's categories.
- Never trigger a full layer data refetch in DuckDB when the user only edits a category color or legend label.

## Constraints

- **Lingui i18n:** Every user-facing string in JSX or props must go through `<Trans>` or `useLingui()` `t` macro. Regenerate catalogs with `pnpm i18n:extract && pnpm i18n:compile`.
- **Design system (`DESIGN.md` & `docs/design/app-view-layout.md`):** Use Mantine theme tokens and CSS Modules (no TailwindCSS, no unnecessary inline styles, no `gray` ramp, no `Callout color="info"`). Group headings in dropdowns appear only when more than one group is non-empty; search appears on selects with more than 8 items.
- **No em dashes** in code comments, docs, or UI copy.
- **Immutability & reference stability:** `MapLayerUpdates` helpers must return the input layer unchanged by reference when nothing changes.
- **Runtime coexistence (`shared/`):** All imports under `shared/` must include `.ts` extensions for Deno compatibility.
- **Testing:** Red/green TDD with pure unit tests (Vitest) plus focused Playwright E2E coverage (per-test timeout <= 45s).

## Approaches Considered

### 1. Schema Cap Lifting (`categories.max(3)`)

- **Approach A (Chosen): Add `AvaMapConfigV9Schema` with `migrateAvaMapConfig.fromV8`.**
  - Preserves V1 through V8 schemas as immutable historical contracts, matching the exact repo pattern used for V6 (`classLabels`), V7 (`spatialFilter`), and V8 (`featureList`).
  - Raises the categorical `categories` cap from `3` to `MAX_CATEGORICAL_CLASSES` (`20`), giving headroom above the 10-category auto-population cap while bounding persisted JSON size.
  - Tradeoff: Touches ~6 files in `shared/models/AvaMap/AvaMapConfig/` and updates version assertions in schema test suites, but keeps schema versioning strictly honest and clean.
- **Approach B (Rejected): Mutate `.max(3)` in-place inside `AvaMapConfigV2Schema`.**
  - Touches fewer files, but silently rewrites the historical V2-V8 validation contract and breaks forward-version monotonicity.

### 2. Distinct-Values & Cardinality Query Design

- **Approach A (Chosen): Reusable `src/clients/queries/ColumnDistinctValues/` client module + TanStack Query hooks.**
  - Lives under `src/clients/queries/` (zero dependency on `GisApp` or `MapLayer`), parameterized by `QueryDataSource.T`, `QueryColumn.T`, `limit`, optional `search`, and optional `filters` + `sourceColumns`.
  - Uses `WorkspaceQuerySession.runQuery` with `AbortSignal` and `neededColumnsByDatasetId` (for unfiltered `Dataset` reads, avoiding reading unused Parquet columns).
  - Returns top `limit` distinct trimmed non-null non-empty values with counts PLUS `totalDistinctCount` in one SQL query via `count(*) OVER ()`.
  - Companion cardinality query (`buildColumnCardinalitySql` / `useColumnCardinalities`) computes exact non-null non-empty distinct counts across candidate columns in one query, prefetched when `ClassificationEditor` opens so switching to **Categories** picks the lowest-cardinality text column instantaneously.
  - Tradeoff: Adds a small, clean query module (~4 focused files), immediately reusable by `FilterSection` / `QueryFiltersField` and `DisputedValuesInput`.
- **Approach B (Rejected): Compute distinct values client-side from already-fetched GeoJSON features.**
  - Fails when the selected column is not yet in `layer.source.queryColumns` (for example under `jitter` sensitivity or before `withQueryColumn`), fails for DuckDB-aggregated point layers (> 10,000 rows), and cannot be reused by `FilterSection` / `QueryFiltersField`.

### 3. Auto-Clustered & DuckDB-Aggregated Point Layers

- **Approach A (Chosen): Honest neutral cluster bubbles + SQL `mode()` for single-row and proportional-symbol aggregated cells.**
  - For both MapLibre auto-clustered `circle` layers (`isAggregated: false`, `featureCount > CLUSTER_AUTO_THRESHOLD`) and DuckDB-aggregated `circle` layers (`isAggregated: true`, `> POINT_AGGREGATE_ROW_THRESHOLD`): multi-point cluster bubbles (`["has", "point_count"]` or `point_count > 1`) group potentially mixed categories, so `_getAutoClusterPaint` sets a neutral cluster bubble color (`#486581`, Avandar neutral steel) whenever `symbology.color.type !== "single"`. Unclustered individual points (`point_count <= 1` or unclustered features) keep `makeColorExpressionFromColor(symbology.color)` and render in their exact category colors.
  - For DuckDB-aggregated `latLngColumns` layers (`> POINT_AGGREGATE_ROW_THRESHOLD`): `compilePointAggregateSql` accepts an optional `categoryColumn` (`{ columnName: string; isText: boolean }`) and projects `mode(NULLIF(trim("col"), '')) AS "col"` (when text) or `mode("col") AS "col"` (when non-text). Every single-row cell (`point_count = 1`) carries its exact category value and paints in its exact category color; multi-row cells on `proportionalSymbol` layers (which never cluster) paint in their dominant category color; and `classifyLayerGeometry` keeps counting `1` per classified feature (matching graduated mode and avoiding attributing minority rows of a mixed cell to the dominant category or shifting counts on zoom).
- **Approach B (Rejected): Leave auto-clustered bubbles falling back to `other.color` and drop categorical columns in `compilePointAggregateSql`.**
  - Breaks categorical coloring completely on datasets over 10,000 rows (every aggregated cell turns grey `Not reported`) and miscolors clusters whenever `other.color` is customized.

## Detailed Design

### 1. Schema & Model Constants (`shared/models/AvaMap/`)

1. **Constants on `MapLayer` (`shared/models/AvaMap/MapLayer/MapLayerModule/MapLayerModule.ts` & `LayerSymbology.types.ts`):**
   - `DEFAULT_MAX_CATEGORICAL_CLASSES = 10`: number of distinct values auto-populated into `categories`.
   - `MAX_CATEGORICAL_CLASSES = 20`: maximum persisted `categories` array length enforced by `AvaMapConfigV9Schema`.
   - Export both on `MapLayerModule` (`defaultMaxCategoricalClasses`, `maxCategoricalClasses`) and re-export `MAX_CATEGORICAL_CLASSES` from `shared/models/AvaMap/MapLayer/MapLayer.ts` for schema files.

2. **`AvaMapConfigV9Schema` (`shared/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigV9Schema.ts`):**
   - Define `V9CategoricalColorSpecSchema` with `categories: z.array(z.strictObject({ value: z.string(), color: z.string(), label: z.string() })).max(MAX_CATEGORICAL_CLASSES).readonly()`.
   - Build `V9ColorSpecSchema`, `V9FillSymbologySchema`, `V9SymbologySchema`, `V9StandardLayerSchema`, `V9AggregateOnlyLayerSchema`, `AvaMapConfigV9LayerSchema`, and `AvaMapConfigV9Schema` (extending `AvaMapConfigV8Schema` with `version: z.literal(9)` and `layers: z.array(AvaMapConfigV9LayerSchema).readonly()`).
   - Update `migrateAvaMapConfig.ts` to add `_migrateVersion8` / `fromV8` (and chain `fromV1`..`fromV7` -> `fromV8` -> V9).
   - Update `AvaMapConfigSchema.ts`, `AvaMapConfig.types.ts` (`Model.Versioned<"AvaMapConfig", 9, AvaMapConfigBody>`), and `AvaMapConfigModule.ts` (`version: 9`).
   - Add `v9SchemaSuites.ts` verifying V8 -> V9 migration, 10-category and 20-category round-trip, and rejection of 21 categories and future `version: 10`.

3. **Property Retention in `MapLayerModule.toPropertyColumnNames` (`shared/models/AvaMap/MapLayer/MapLayerModule/MapLayerModule.ts`):**
   - When `popupNames !== "all"`, append both:
     - `layer.disputedStatusColumn` (when `type === "queryColumn"`), and
     - `layer.symbology.color.value` (when `layer.symbology.type !== "heatmap"`, `layer.symbology.color.type !== "single"`, and `layer.symbology.color.value.type === "queryColumn"`).
   - Resolve each via `layer.source.queryColumns` + `QueryColumn.getDerivedColumnName`, deduplicating against `popupNames`.

### 2. Categorical Palette (`src/views/GisApp/layers/CategoricalPalettes/CategoricalPalettes.ts`)

Provide a colorblind-safe 10-color qualitative palette (Okabe-Ito core + Paul Tol Muted extensions, high contrast on light basemaps, distinct from `#969696` Other and `#ced4da` No Data):

```ts
const DEFAULT_CATEGORICAL_PALETTE = [
  "#0072b2", // blue
  "#e69f00", // amber
  "#009e73", // bluish green
  "#d55e00", // vermilion
  "#cc79a7", // reddish purple
  "#56b4e9", // sky blue
  "#8c564b", // warm brown
  "#332288", // indigo
  "#999933", // olive
  "#882255", // wine
] as const;
```

- `DEFAULT_OTHER_COLOR = "#969696"`
- `DEFAULT_NO_DATA_COLOR = "#ced4da"`
- `DEFAULT_AUTO_CLUSTER_COLOR = "#486581"` (neutral steel for multi-point clusters of classified layers)
- `swatchColors`: the 10 palette colors plus `["#969696", "#486581", "#2b8cbe", "#756bb1", "#e31a1c"]` (15 swatches, `swatchesPerRow={5}` in `ColorPicker`).
- `getColorAtIndex(index: number): string`: returns `DEFAULT_CATEGORICAL_PALETTE[index % DEFAULT_CATEGORICAL_PALETTE.length]!`.
- `makeCategoriesFromDistinctValues(values: readonly { value: string }[]): MapLayer.CategoryColor[]`: slices to `DEFAULT_MAX_CATEGORICAL_CLASSES` (10) and maps each to `{ value, label: "", color: getColorAtIndex(index) }`.

### 3. Reusable Distinct-Values & Cardinality Query (`src/clients/queries/ColumnDistinctValues/`)

Create a general-purpose query module usable by both GIS categorical classification and `FilterSection` / `QueryFiltersField`:

1. **`buildColumnDistinctValuesSql.ts`:**
   - Pure SQL builder accepting:
     - `relation`: either `{ type: "table"; tableName: string; columnName: string }` or `{ type: "subquery"; sourceSql: string; columnName: string }`
     - `dataType: AvaDataType.T`
     - `limit: number` (positive integer, clamped `>= 1`)
     - `search?: string` (optional substring match for future filter pickers; escapes `\`, `%`, `_` with `ESCAPE '\'` and applies case-insensitive `LIKE` against `CAST(<valueExpr> AS VARCHAR)`)
   - Value expression by `dataType` so DuckDB distinct values match JS feature properties across both Arrow (`duckDbArrowResults.ts`) and `json_object` (`compileGeometryColumnQuery.ts`):
     - `varchar`: `trim("col")` with `WHERE "col" IS NOT NULL AND trim("col") <> ''`.
     - `bigint`, `double`, `boolean`: `"col"` directly with `WHERE "col" IS NOT NULL`. Returning the raw scalar lets Arrow convert `DOUBLE` `1.0` -> JS `1` and `BIGINT` -> JS `number`, so `String(row.value)` matches `String(feature.properties[col])` identically (`"1"` === `"1"`, never `"1.0"` vs `"1"`).
     - `date`, `time`, `timestamp` (for reuse by future filter value pickers): `CAST("col" AS VARCHAR)` with `WHERE "col" IS NOT NULL`.
   - Emits:
     ```sql
     WITH grouped AS (
       SELECT
         <valueExpr> AS "value",
         count(*) AS "row_count"
       FROM <table-or-subquery>
       WHERE <notNullAndOptionalSearchPredicate>
       GROUP BY 1
     )
     SELECT
       "value",
       "row_count",
       count(*) OVER () AS "total_distinct_count"
     FROM grouped
     ORDER BY "row_count" DESC, CAST("value" AS VARCHAR) ASC
     LIMIT <limit>
     ```
   - `parseColumnDistinctValuesRows(rows: readonly UnknownRow[]): ColumnDistinctValuesResult`:
     - Converts `row.value` via `String(row.value).trim()` and converts `bigint` or `number` counts safely to `number`.
     - Returns `{ values: readonly { value: string; count: number }[], totalDistinctCount: number, hasMore: boolean }` where `hasMore = totalDistinctCount > values.length`.

2. **`buildColumnCardinalitySql.ts`:**
   - Pure SQL builder accepting `relation` (`tableName` or `sourceSql`) and `columns: ReadonlyArray<{ index: number; columnName: string }>` (capped to at most 50 columns so wide tables stay fast).
   - Emits a single query:
     ```sql
     SELECT
       count(DISTINCT NULLIF(trim(CAST("col_0" AS VARCHAR)), '')) AS "distinct_0",
       ...
     FROM <table-or-subquery>
     ```
   - `parseColumnCardinalityRow(options: { row: UnknownRow | undefined; columnIds: readonly QueryColumn.Id[] }): Map<QueryColumn.Id, number>`.

3. **`runColumnDistinctValuesQuery.ts` & `runColumnCardinalityQuery.ts`:**
   - Resolves `relation` from `dataSource: QueryDataSource.T`, `column(s)`, and optional `filters?: StructuredQuery.FilterGroup` + `sourceColumns?: readonly QueryColumn.T[]`:
     - When `filters` has rules and `sourceColumns` is ready (hydrated with column IDs), compiles a minimal `StructuredQuery` containing only the target column(s) + `filters` via `structuredQueryToSql` and wraps it as `{ type: "subquery", sourceSql, columnName: QueryColumn.getDerivedColumnName(column) }`.
     - Otherwise reads `RelationRef.toTableName(makeRelationRefFromQueryDataSource(dataSource))` directly with `columnName: QueryColumn.getSourceColumnName(column)` and passes `neededColumnsByDatasetId` when `Model.isOfModelType(dataSource, "Dataset")`.
   - Executes via `WorkspaceQuerySession.runQuery({ rawSql, workspaceId: dataSource.workspaceId, signal, neededColumnsByDatasetId })`.

4. **`useColumnDistinctValues.ts` & `useColumnCardinalities.ts`:**
   - TanStack Query hooks wrapping the runners above.
   - Stable query keys include `dataSource.id`, `columnName` (or column names), `limit`, `search`, and `filters` (serialized when active).
   - Automatically pass `signal` from `queryFn` to cancel obsolete DuckDB work on rapid switches.
   - Disabled cleanly when `dataSource === undefined` or `enabled === false` or no columns are provided.

### 4. Candidate Columns & Default Lowest-Cardinality Selection (`src/views/GisApp/panels/LayerInspector/ClassificationEditor/`)

1. **`getCategoricalLayerColumns.ts`:**
   - Deduplicates `[...layer.source.queryColumns, ...(layer.source.sourceColumns ?? [])]` by `column.baseColumn.id` (preserving already-selected `queryColumns` first so IDs stay stable).
   - For area-aggregation bindings (`joinToBoundaries`, `aggregatePointsToBoundaries`, `binPointsToGrid`) and `bufferOfLayer`, returns empty lists (`{ textColumns: [], otherColumns: [], allColumns: [] }`) because those layers do not carry arbitrary row-level categorical query columns.
   - Excludes:
     - List columns (`QueryColumn.isList(column)`).
     - Temporal columns (`AvaDataType.isTemporal(column.baseColumn.dataType)`: `date`, `time`, `timestamp`), matching `ColumnProfileSql.LISTABLE_TYPES` and avoiding Arrow epoch-ms vs JSON ISO-string mismatch (dates/times are handled by the map time slider or graduated mode).
     - Bound location/geometry columns (`latLngColumns`: `latitude`, `longitude`; `geometryColumn`: `column`).
   - Partitions remaining columns into `{ textColumns, otherColumns, allColumns }` where `textColumns` have `AvaDataType.isText(column.baseColumn.dataType)` (`varchar`), `otherColumns` hold `boolean`, `bigint`, and `double`, and `allColumns = [...textColumns, ...otherColumns]`.

2. **`getDefaultCategoricalColumn.ts`:**
   - Pure selector taking `{ columns: { textColumns, otherColumns }, countsByColumnId?: ReadonlyMap<QueryColumn.Id, number> }`:
     - Picks the candidate pool: `textColumns` if non-empty, otherwise `otherColumns`. If empty, returns `undefined`.
     - When `countsByColumnId` is absent, returns `pool[0]`.
     - When `countsByColumnId` is present, ranks candidates in `pool` by tier:
       1. Tier 0 (preferred): `distinctCount >= 2` -> smallest `distinctCount` wins (ties broken by original pool order).
       2. Tier 1: `distinctCount === 1` -> first in pool order.
       3. Tier 2: `distinctCount === 0` or unknown -> first in pool order.
     - Example: on a dataset with `country` (1), `facility_type` (4), `district` (8), `facility_name` (92), it picks `facility_type` (4), not `country` (1) and not `facility_name` (92).

3. **`ClassificationEditor.tsx` & `ClassificationColorModeSelect.tsx`:**
   - Prefetch `useColumnCardinalities` inside `ClassificationEditor` for the layer's preferred candidate pool (`textColumns` if non-empty, else `otherColumns`), passing `countsByColumnId` and `isSettled` to `ClassificationColorModeSelect`.
   - In `ClassificationColorModeSelect`:
     - Disable the `Categories` option (`disabled: allColumns.length === 0 && colorType !== "categorical"`) when the layer has no eligible categorical query column (covering `joinToBoundaries`, `aggregatePointsToBoundaries`, `binPointsToGrid`, `bufferOfLayer`, and layers with zero eligible columns).
     - If an existing saved layer is already in `categorical` mode with `areaAggregation` (legacy fixture/config), keep the option enabled and let `CategoricalControls` render its saved categories and `Other` row without crashing.
   - When switching `Color mode` to `"categorical"`:
     - Call `getDefaultCategoricalColumn` to pick the default column, add it via `withQueryColumn({ layer: current, column })`, and initialize `symbology.color` with `categories: []`, `other: { color: DEFAULT_OTHER_COLOR, label: "" }`, and preserved `noData`.
     - If cardinality was not yet settled at the moment the user clicked **Categories**, record a ref `{ layerId, initialColumnId }` so that once cardinality settles (and only if the user has not manually picked a column or edited categories yet), the editor upgrades to the lowest-cardinality column if different.
   - Render `ClassificationHistogram` only when `color.type !== "single"`. For `categorical` mode, each histogram bar renders with `style={{ height, backgroundColor: entry.color }}` and accessible label using `entry.label || t\`Other\``.

### 5. `CategoricalControls` UI & Layer Updaters

1. **Layer updaters (`src/views/GisApp/layers/MapLayerUpdates/categoricalColorUpdates.ts`, spread onto `MapLayerUpdates`):**
   - `withCategoryColumn({ layer, column })`: calls `withQueryColumn`, updates `color.value` to `{ type: "queryColumn", column: column.id }`, clears `categories: []`, resets `other.label: ""`, preserves `other.color`, `noData`, and `geoBinding`. Returns `layer` unchanged if already on the same column and already in `queryColumns`.
   - `withCategories({ layer, categories })`: replaces `color.categories` (returns unchanged if identical).
   - `withCategoryColor({ layer, categoryIndex, color })`: updates one category's color (returns unchanged if same).
   - `withCategoryLabel({ layer, categoryIndex, label })`: updates one category's display `label` without changing its matched `value` (returns unchanged if same).
   - `withCategoryOtherColor({ layer, color })`: updates `color.other.color`.
   - `withCategoryOtherLabel({ layer, label })`: updates `color.other.label`.

2. **Component tree (`src/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/`):**
   - `CategoricalControls.tsx`:
     - Renders `CategoricalColumnSelect` (when `color.value.type === "queryColumn"`).
     - Runs `useColumnDistinctValues` for the active `queryColumn` with `limit: DEFAULT_MAX_CATEGORICAL_CLASSES` (10) and active `layer.source.filters` (when hydrated).
     - Auto-populates `categories` via `MapLayerUpdates.withCategories` ONLY when:
       - the distinct-values query succeeded for the exact active `layer.id` + `column.id` + `filters`, AND
       - `color.categories.length === 0` or every existing category is an empty legacy placeholder (`value === "" && label === ""`), AND
       - this `(layerId, columnId, filtersKey)` request has not already been applied.
       - Inside `onLayerChange((current) => ...)`, re-checks that `current` is still on `color.type === "categorical"` and the same `column.id` with unpopulated categories before writing.
     - Computes per-category display counts: reads from `layer.legend.entries` when the layer's classified entries match `color.categories` (so counts reflect AOI/time/spatial filters and match the map legend exactly), falling back to the distinct-values query's counts while the layer query is pending.
     - Shows compact loading text while loading initial categories, an inline error + retry button on query failure, or empty-state text (`No values found in this column.`) if 0 values exist.
     - Renders `CategoricalClassList` (`Fieldset` with `legend={t\`Categories\`}`, `variant="unstyled"`):
       - One `CategoricalClassRow` per category (matching `GraduatedClassRow.tsx` layout and CSS module tokens):
         - Swatch button opening Mantine `Popover` + `ColorPicker` (`swatches={CategoricalPalettes.swatchColors}`, `swatchesPerRow={5}`, `onChangeEnd`).
         - Label `TextInput` (`placeholder={category.value}`, `value={category.label}`, `aria-label={t\`${category.value} label\`}`).
         - Right-aligned muted tabular-nums count (`font-variant-numeric: tabular-nums`).
       - When `hasMore` (`totalDistinctCount > categories.length`), renders a compact muted caption explaining that the top N of M values are shown and the remaining values are grouped as Other.
       - Renders the `Other` row (`CategoricalClassRow` with `placeholder={t\`Other\`}`, `value={color.other.label}`, color swatch popover for `color.other.color`, and count shown when `otherCount > 0`).
   - `CategoricalColumnSelect.tsx`:
     - Mantine `Select` with `label={t\`Column\`}`, `allowDeselect={false}`, `searchable={allColumns.length > 8}`.
     - Groups `Text` and `Other` only when both groups are non-empty; otherwise flat option list.

### 6. Rendering, Classification, Legend, & Export Pipeline Fixes

1. **`compileGeometryColumnQuery.ts` (`_getPropertyColumnNames`):**
   - In addition to popup columns and `disputedStatusColumn`, include the active classified color column when `layer.symbology.type !== "heatmap"`, `layer.symbology.color.type !== "single"`, and `layer.symbology.color.value.type === "queryColumn"`.

2. **`MapLayerData.getQueryKeyFromMapLayer` (`MapLayerData.ts`):**
   - Include only the classified color column ID (not colors/labels/palette) when `layer.symbology.type !== "heatmap"`, `layer.symbology.color.type !== "single"`, and `layer.symbology.color.value.type === "queryColumn"`.
   - Switching color column on a `geometryColumn` layer with restricted popup or on a DuckDB-aggregated `latLngColumns` layer invalidates the query cache cleanly; changing colors or labels keeps the query key identical and skips DuckDB refetch.

3. **DuckDB point aggregation (`compilePointAggregateSql.ts`, `runPointLayerQuery.ts`, `runLatLngLayer.ts`):**
   - Add optional `categoryColumn?: { columnName: string; isText: boolean }` to `CompilePointAggregateSqlOptions` and `RunPointLayerQueryOptions`.
   - In `compilePointAggregateSql`: when `categoryColumn` is set (and `categoryColumn.columnName !== valueColumnName`), project `NULLIF(trim("col"), '')` (when `isText`) or `"col"` (when non-text) in `_buildCoordinateProjectionSql` and emit `mode(...) AS "col"` in the `GROUP BY` output.
   - In `runLatLngLayer`: pass `categoryColumn` when `layer.symbology.type !== "heatmap"`, `layer.symbology.color.type === "categorical"`, and `layer.symbology.color.value.type === "queryColumn"`.

4. **Auto-clustered circle layers (`makeLayerSpecFromMapLayer.ts` & `makeClusterLayerSpecsFromMapLayer.ts`):**
   - Extend `ClusterPaint` with optional `clusterColor?: string | ExpressionSpecification` (defaulting to `paint.color` when omitted).
   - `_buildClusterCircleLayerSpec` uses `paint.clusterColor ?? paint.color`; `_buildUnclusteredCircleLayerSpec` uses `paint.color`.
   - `_getAutoClusterPaint` sets `clusterColor: DEFAULT_AUTO_CLUSTER_COLOR` (`#486581`) whenever `symbology.color.type !== "single"`, for both MapLibre auto-clustered and DuckDB-aggregated `circle` layers (so multi-point bubbles holding mixed categories render honestly in neutral steel), while keeping `color: makeColorExpressionFromColor(symbology.color)` for unclustered individual points and lone cells.

5. **Line symbology classification (`StyleSection.tsx`):**
   - Include `symbology.type === "line"` in `_canClassify` so line layers can also open the classification editor and use categorical color.

6. **Classification & Legend (`classifyLayerGeometry.ts`, `LegendEntries.tsx`, `getExportLegendEntries.ts`, `GisAppExportSurfaces.tsx`):**
   - In `_classifyCategories`:
     - Normalize string values with `.trim()`. Treat `null`, `undefined`, and empty/whitespace-only strings as `noData`.
     - Match against `color.categories` where `category.value !== ""` using exact equality against the normalized string (`typeof value === "string" ? value.trim() : String(value)`).
     - Count `1` per classified feature (matching graduated mode).
   - In `_buildCategoryLegendEntries`:
     - Skip legacy empty-value placeholder categories (`category.value === ""`).
     - Emit each category with `label: category.label.trim() || category.value` and its real count.
     - Emit the `Other` entry (`type: "value"`, `color: color.other.color`, `label: color.other.label.trim()`, `count: otherCount`) ONLY when `otherCount > 0`.
     - Emit `noData` ONLY when `noDataCount > 0`.
   - In `LegendEntries.tsx`:
     - Keep blank-label fallback (`Suppressed` / `Not reported` / `Other`) and key each `<li>` with `${entry.type}-${index}-${entry.label}` so duplicate custom labels never collide in React keys.
   - In `getExportLegendEntries.ts` & `GisAppExportSurfaces.tsx`:
     - Pass localized fallback labels (`otherLabel`, `noDataLabel`, `suppressedLabel` alongside `heatmapLowLabel`, `heatmapHighLabel`) so blank `Other` / `Not reported` / `Suppressed` entries never print with empty labels in exported PDFs.

## Verification & Testing Plan

1. **Unit tests (Vitest, pure where possible):**
   - `shared/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/__tests__/v9SchemaSuites.ts` & updated `AvaMapConfigSchema.test.ts`: V8 -> V9 migration, 10-category and 20-category round-trip, rejection of 21 categories and future version 10.
   - `shared/models/AvaMap/MapLayer/MapLayerModule/__tests__/MapLayerModule.disputedStatus.test.ts` (or dedicated property-columns test): `toPropertyColumnNames` retains categorical/graduated `queryColumn` when `popup.columnIds !== "all"`, deduplicates, and ignores `areaAggregation`.
   - `src/clients/queries/ColumnDistinctValues/`: SQL generation and row parsing for `buildColumnDistinctValuesSql` (table vs filtered subquery, search escaping, `total_distinct_count` / `hasMore`, `bigint` conversion) and `buildColumnCardinalitySql`.
   - `src/views/GisApp/panels/LayerInspector/ClassificationEditor/`:
     - `getCategoricalLayerColumns`: text-first ordering, excludes list columns and bound lat/lng/geometry columns.
     - `getDefaultCategoricalColumn`: lowest cardinality with `>= 2` preferred over constant `1` and empty `0`, fallback when no text columns exist.
     - `ClassificationEditor` / `CategoricalControls`: switching to Categories picks lowest-cardinality text column, populates up to 10 values with palette colors and counts, shows truncation caption when `hasMore`, allows renaming legend label and changing swatch color without altering raw `value`, guards against stale async responses, does not overwrite saved categories, preserves `geoBinding`.
   - `src/views/GisApp/layers/`:
     - `classifyLayerGeometry`: trims values, treats blank strings as `noData`, omits `Other` when `otherCount === 0`, includes `Other` with real count when `otherCount > 0`, falls back to `category.value` when `category.label` is blank, uses custom `category.label` when set, matches JS numeric/boolean values (`1`, `true`) cleanly.
     - `compileGeometryColumnQuery`: retains categorical/graduated color column in `json_object(...)` when `popup.columnIds !== "all"`.
     - `compilePointAggregateSql`: includes `mode(...)` for `categoryColumn` (both text and non-text) on aggregated point layers.
     - `makeLayerSpecFromMapLayer`: auto-clustered and aggregated circle layers with categorical color use neutral cluster bubble color (`#486581`) and categorical color expression on unclustered points/lone cells.
     - `MapLayerData.getQueryKeyFromMapLayer`: changes when color column ID changes; stays unchanged when only category colors/labels change.
     - `getExportLegendEntries`: renders category labels and localized `Other` / `Not reported` fallbacks.
     - `StyleSection`: offers `Edit classification` for `line` symbology.
2. **Playwright E2E tests (run individually, <= 45s timeout):**
   - Existing `tests/e2e/gis-point-classification.spec.ts` continues passing.
   - New focused Playwright E2E test (`tests/e2e/gis-categorical-point-color.spec.ts`): imports a lat/lng point CSV containing multiple text columns of differing cardinality (e.g., unique `name`, constant `country`, low-cardinality `category`, plus a column with > 10 distinct values), switches Color mode to **Categories**, verifies it defaults to the lowest-cardinality text column (`category`, not `latitude` or `country` or `name`), verifies real values and counts appear in the editor and legend without `Other 0`, renames a legend label and changes a color, switches to the >10-value column and verifies `Other` grouping with real count, saves, reloads the page, and confirms the categories, custom label, and legend persist across reload.
3. **Static & i18n checks:**
   - `pnpm i18n:extract && pnpm i18n:compile`
   - `pnpm tsc -b --force`
   - Relevant `pnpm eslint` / `oxlint` checks on all touched files.

## What Is Left to the Builder

- Exact helper decomposition and CSS class names within the specified module folders, adhering to `docs/rules/typescript.md` (<= 45-line functions, `_` private helpers, no single-line `if`, JSDoc on public exports) and `docs/rules/testing.md` (pure shared-pool unit tests where possible).
- Exact test fixture CSV content for the new E2E test (following the pattern in `tests/data/gis/`).
- Moving this spec from `docs/specs/2026-12-20-categorical-color-design.md` to `docs/archive/2026-12-20-categorical-color-design.md` when implementation is complete.

## Decisions

| ID and scope | Question and options | Recommended and why | User chose | Rejected alternatives | Followed recommendation? | Rationale and impact |
| --- | --- | --- | --- | --- | --- | --- |
| A1, review limit | Both reviewers still requested changes after three fix cycles. One more fix cycle, accept publishing hidden color values and open the PR, or shelve? | One more fix cycle: a published map must not contain a value the popup leaves out. | One more fix cycle | Accept and open PR, shelve | Yes | Reason unstated. Overrides the three-cycle limit once. |
| B1, publish leaks | A published map could still reveal hidden values: a shared size and color column, and renamed category keys. Fix both simply, open the PR and file both, or shelve? | Fix both simply: a published map must not contain a value the popup leaves out. | Fix both simply: refuse to publish the shared hidden column, and replace hidden category values in the published file | Open PR and file both, shelve | Yes | Reason unstated. Adds one more fix cycle. Publishing now fails for a popup-excluded column that sets both size and color. |
| C1, hidden legend leak | With a layer's legend hidden, the published file still held hidden category values. Fix and check only that, fix and go straight to the PR, open the PR and file it, or shelve? | Fix, have one reviewer check only that change, then open the PR. | Write-in: "Fix it and continue with the appropriate review cycles we have defined in software-factory" | Fix and check only that, fix straight to PR, open PR and file it, shelve | No | Reason unstated. Both reviewers re-review under the normal factory loop. |
