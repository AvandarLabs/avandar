# AVA-923 | Inspect every point under a click

[Issue and reproduction](https://linear.app/avandar/issue/AVA-923/clicking-map-points-that-share-a-spot-opens-only-the-top-one-list) · 2026-12-31

When several requests share a district center, the map can draw one dot over
another. A map editor needs to open any of those requests without moving the
points, changing zoom or hiding layers.

## What the editor shows

In Pan, use the existing hit test at the clicked pixel. When an individual
data point is on top, include all individual points whose symbols cover
that pixel, even when their centers differ. One distinct row opens its details
immediately. Two or more open the existing details drawer.

```text
Points here (3)                              Close

Requests (2)
Request       Status
R-104         Open                            View
R-108         Closed                          View

Schools (1)
School        Students
Lakeside      321                             View
```

- Show one scrollable list of labeled tables. The first rendered hit for each
  layer sets its position, top first. Keep hit order within each layer.
  Include groups of one. Counts cover all distinct matches, across all pages.
- Each table uses its own layer's popup columns and hidden-field rules.
  Page each group independently in memory, 50 rows at a time. Show no cluster
  zoom action and fetch no leaves.
- A row or its **View** button opens its details with the owning layer's
  popup link and applicable place actions. Keep internal place IDs, paint
  fields and computed category values hidden. **Back to results** restores
  all groups and their page numbers. A new inspector selection or Close
  discards the previous results, detail and pages.
- Clicking empty space or using another map tool keeps the existing behavior.
  A topmost annotation, line, polygon, real cluster bubble or multi-row
  aggregate cell keeps its existing action. Exclude those hits from point
  results when they lie underneath. Real clusters retain their own paging
  and zoom.

## Approaches

| Approach | Trade-off |
| --- | --- |
| All matching rows grouped by layer (chosen) | Every hit is reachable. Carry layer identity through paging and drill-down so a school never inherits request fields or actions. |
| Rows from the top layer only | Reuses one set of columns but leaves other matching layers inaccessible from the click. |

## Implementation boundaries

Inspection found three places that can lose a row. The canvas in
`MapInstanceHelpers.ts` takes only the first rendered hit. The editor in
`useGisAppMapCallbacks.ts` matches only the base paint ID. The render list
from `makeLayerRender.ts` can omit the lone-point ID when a large Circle
layer automatically clusters. These are code findings, pending runtime tests.

- Preserve the canvas's single query and first-hit routing. Supply additional
  individual point hits to the editor without changing the viewer's first
  feature or the feature list's direct opens. Resolve base and unclustered
  paint IDs with `MapLayerIds`. Include a missing unclustered paint layer in
  the editor only when its interactive owner and that paint layer are present.
- Deduplicate rendered copies by owning layer and present feature ID. The
  row index starts at zero. Preserve separate IDs, equal IDs across layers
  and hits without IDs. Never infer identity from coordinates or field values.
- Keep the result local to the inspector. Retain the clicked features and
  owner IDs, and use each owner's current configuration when displaying them.
  Never fall back to a different layer's settings if an owner disappears.
  Reuse the cluster table body and existing single-feature view. Translate
  new labels with Lingui.
- No changes to stored maps, source data, privacy or positioning, geocoding,
  heatmap interactivity, render generation, the read-only viewer, or AVA-935
  point spreading and its hit IDs. The builder owns the internal state shape
  and component split within these limits.

## Acceptance checks

| Exercise | Expected result |
| --- | --- |
| Two rows at one coordinate in Circle and in Cluster at zoom 15 | Both appear once. Either opens and returns to the list. A lone unclustered row opens directly. |
| Overlapping proportional symbols or individual points on an automatically clustered Circle layer | Each rendered row is reachable without changing the underlying style. |
| Repeated render copies and identical values across layers | Only repeated identities within an owner collapse, including ID zero. |
| Two groups, each over 50 rows | The groups page independently. Opening a lower-layer row uses its fields and actions. Back restores both pages. A replacement selection starts fresh. |
| Bubble, counted cell, annotation or shape above points, non-Pan mode, viewer popup | Existing behavior remains intact. No extra data query or cluster control for plain points. |

## Decisions

| ID and scope | Question and options | Recommended and why | User chose | Rejected alternatives | Followed recommendation? | Rationale and impact |
| --- | --- | --- | --- | --- | --- | --- |
| A1, layers | Group all matches by layer or keep only the top layer? | Group to reach all rows with their own fields and actions. | Group by layer, top first. | Top layer only. | Yes | Reason unstated. Preserve owners throughout selection. |
| B1, design | Approve this interaction now or hold for changes? | Approve to reuse the drawer and make every matched row reachable. | Approved the proposed interaction. | Withhold approval pending changes. | Yes | Reason unstated. Independent 50-row pages, direct single opens and Back as described above. |

The user approved the interaction. Written spec review was delegated at
intake. This spec is self-approved by the planner.
