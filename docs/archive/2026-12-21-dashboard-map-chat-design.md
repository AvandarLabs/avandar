# Saved maps in dashboard chat

## Why

When a dashboard author asks “¿Y un mapa de dónde vienen las solicitudes?”,
chat should help them put a saved map on the dashboard. The editor already
supports this block. Both chat runtimes omit it from their tools.

## Experience

Answer in the user's language. Resolve the dataset from the request and
conversation, asking for clarification if ambiguous. Check saved maps before
drawing conclusions from column names.

| Situation                            | Chat behavior                                                                                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| One matching map                     | Name it and offer to add it. On confirmation or an explicit add request, insert one Map block through the existing dashboard flow.                     |
| Several matches                      | Offer the readable choices by name and ask which one. Honor an unambiguous selection.                                                                  |
| No match                             | Explain that a map must first be created in Maps. Include a Markdown link with the dataset selected and invite the author to return after saving.      |
| No match and no apparent coordinates | Include the link and state what is missing. Suggest supplying latitude and longitude now or geocoding addresses when bulk geocoding becomes available. |
| Map lookup unavailable               | Explain the limitation honestly. Avoid claiming the list is empty or inventing a map. Keep unrelated chat working.                                     |

Use available column names and types as clues, including qualified numeric
latitude/longitude pairs and possible WKT, WKB or GeoJSON geometry. Ambiguous
X/Y or text columns need confirmation in Maps. Mention boundary joins when
appropriate. Avoid definitive claims about unsampled data or promising that
geocoding runs today.

## Approaches

The coordinator selected shared map handling for both online runtimes.
Changing only the default prompt leaves the tool unable to insert a map and
produces inconsistent answers for Pi users. A separate map creation tool
would duplicate the Maps editor and require chat to make persistent writes.
Instead the existing Maps page offers an explicit creation action. Opening a
link, refreshing or remounting has no write side effects.

## Contract and access

- Extend the shared block union, field checks and tool schemas with
  `{ kind: "Map", mapId: string }`. Require a UUID. Preserve the ID through
  text transforms. Use the readable record for any displayed name. The Puck
  item has type `Map`, a fresh block ID, the saved map ID and the same
  default settings as manual embedding. Preserve summaries, previews,
  confirmation cards, one-block behavior and unsaved editor semantics.
  Data Explorer treats Map as dashboard-only and runs no SQL for it.
- Use caller-scoped reads with row-level security and explicit workspace
  filters in both online paths. Read the active workspace's slug by ID and
  select only map ID, name and `config->layers`. Match dataset sources
  via `source.dataSource` of type Dataset and boundary references via
  `geoBinding.boundary.datasetId`. Deduplicate and intersect with readable
  workspace datasets. Skip malformed layers and concept sources. Never send
  map configurations or unrelated source identifiers to the model.
- Supply compact, deterministic map metadata and dataset links as data,
  separate from static instructions. Treat names as untrusted. Validate
  map IDs against the caller's readable maps in the active workspace at
  default response parsing and at Pi tool execution, including any deferred
  confirmation that could replay a stale reference. Reject missing, unknown,
  inaccessible or cross-workspace IDs without mutation or success text.
  A browser-provided list cannot authorize a server response.
- Give Pi a new prompt/tool version, preserving older clients' schemas and
  instructions. Keep the proxy authoritative for online context. Offline,
  explain saved-map support and the need to reconnect for discovery or
  insertion when current access cannot be verified. Provide the Maps link
  when workspace and dataset are known. Never rely on stale permissions.

## Opening Maps

Use a root-relative `/<workspaceSlug>/map?datasetId=<uuid>` link with encoded
values derived from trusted workspace and dataset records. Preserve unsaved
dashboard edits by opening this destination in a separate tab with opener
protection. Leave other Markdown links alone.

The existing Maps list accepts an optional dataset ID. Resolve it among
datasets the caller can read in this workspace. A manager sees an action
such as “New map with Requests”. A click creates one map with a single
layer from the resolved dataset using `MapLayer.fromDataSource` and the
existing config helpers, then opens its editor for normal layer setup.
Guard pending creation. While resolving, avoid accidental empty creation.
Missing, invalid or inaccessible selections fall back to the ordinary list
without exposing dataset details. Retain existing view and manage checks.
Localize visible controls through Lingui.

## Acceptance evidence

Exercise the Spanish request, explicit add and ambiguity rules, no match,
missing or uncertain geography and unavailable context in prompt tests.
Cover both tool contracts, old Pi versions, offline limits, layer extraction,
workspace scoping including owners, denied or fabricated IDs, summaries,
preview and Puck output, and Explorer behavior. Verify preselection,
permissions, link safety, no write on navigation, one insert on click and
unchanged ordinary creation. Use focused behavioral tests and repository
verification. No schema changes, bulk geocoding, new map renderer or
automatic dashboard save are part of this work. Helper locations and test
fixtures are left to the builder.
