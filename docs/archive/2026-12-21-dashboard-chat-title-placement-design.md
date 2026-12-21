# Dashboard titles and block placement in chat

[AVA-873](https://linear.app/avandar/issue/AVA-873) • 21 December 2026

People building a dashboard in chat expect a title request to change the name
and a position word to determine where content goes. A one-row result should
take about the space of a header and one row. Today a heading and a tall table
both land at the end.

## What the user sees

| Request in the editor | Result |
| --- | --- |
| “Ponle de titulo Solicitudes Fundacion Oli” or “Call it Applications” | The editor and browser tab show the new name. Chat confirms the name and reminds the user to save. The block count stays the same. |
| “Add a heading called Applications” | A heading appears in the content. The dashboard keeps its name. |
| “Pon el total de solicitudes en grande arriba” | A compact result table goes first, below the dashboard header. Chat can explain the current table format. |
| “Add a note above the table” or “after Expenses” | The new block goes immediately before or after the identified block. If two blocks fit, chat asks which one. |
| “Add a divider” | A divider appears last. |

Save persists the title and blocks together and refreshes the list. Discarding
the draft leaves the saved dashboard alone. The viewer tab uses the name of
the version being viewed. Leaving a dashboard restores the previous tab title.
Respect hidden titles, other page settings and the existing publishing boundary.

## Approaches

| Scope | Trade-off |
| --- | --- |
| Default hosted chat only | Smallest change, but switching offline loses both actions. |
| Shared behavior across hosted chat and the online and offline Data Agent | More integration tests and a new agent prompt version. Keeps the demo usable offline and follows the existing dashboard confirmation rules. |
| Include nested layout editing | Supports side-by-side requests but requires choices about slots, widths and rearranging existing content. |

The proposed scope is shared behavior across chat paths. Use top-level
insertion only. Chat should explain the limit and offer above or below when
asked to create columns or insert inside a container. Existing nested blocks
stay intact. Moving, editing and removing existing blocks belong with
[AVA-679](https://linear.app/avandar/issue/AVA-679). Headline numbers belong
with [AVA-841](https://linear.app/avandar/issue/AVA-841).

## Dashboard actions

Support one dashboard action per answer. Distinguish a request for a dashboard
name from a heading or chart title in English and Spanish, including unaccented
Spanish. A missing name calls for clarification. Keep SQL, clarification,
case tools, and Data Explorer chart generation working independently.

- Hosted chat offers `renameDashboard({ title })` only for an editor route with
  a dashboard ID. Carry a validated rename through parsing, empty-result
  detection, response assembly and browser application. A tool-only response
  must produce a confirmation. Reject invalid targets even if a model emits
  an unadvertised tool.
- The agent uses `rename_dashboard` with a dashboard target and title. Use
  `data-agent-v7` for the new tool, extended add tool and instructions. Preserve
  the v1 through v6 contracts for older clients. Keep browser, proxy, plugin
  name reservations, offline tool routing and test fixtures in sync.
- A title is trimmed, nonempty plain text, at most 200 characters for chat.
  Reject malformed or oversized values. Resolve agent placeholders on device
  before applying. Reject unresolved or earlier-session placeholders. Preserve
  the model-safe reply for hosted history and chat titles, even when the
  local confirmation shows the restored name. Keep confirmations accurate for pending, applied, canceled,
  unavailable and failed operations. Localize app-generated copy through Lingui.
- Extend `addDashboardBlock` and the block argument of `add_dashboard_block`
  with optional `position`. Accept `"top"`, `"bottom"`, `{ before: blockId }`
  or `{ after: blockId }` for all supported kinds. Reject malformed positions
  including both keys at once. Omission means bottom. Keep placement metadata
  out of stored Puck props. Preserve SQL consent and chart validation.

## Finding a block privately

Take a fresh, ordered snapshot of top-level content at send time. Prefer live
unsaved data for the matching editor. The agent may use the current viewer's
accessible config as it does for tiles. Keep dashboard identities separate.
A layout counts as one block. Both a static table and a table visualization
must be recognizable as tables.

- Give each addressable item a short turn-local ID such as `b3`, its one-based
  ordinal, an allowlisted kind and a short structural label such as “bar chart”.
  Map the ID to the stable Puck ID locally, scoped to the dashboard and turn.
  Resolve it before queueing or creating a confirmation card. Never resolve an
  old ordinal against a reordered page. Skip malformed or duplicate IDs.
- For named anchors, compare visible names locally with phrases in the user's
  current outgoing question using normalized case, accents and whitespace.
  Use heading text, explicit titles and visualization prompts. Mark matches
  by character offsets in the already approved outgoing text. A typed
  name can identify a block without uploading its saved text. Prefer a unique
  full match. Ask by kind or ordinal when ambiguous or unresolved. Avoid
  guessing IDs. Keep the first 24 entries, preserving explicitly matched
  entries in that budget, in order, replacing trailing unmatched entries as
  needed. Report omitted count and avoid claiming
  uniqueness when truncated. Top and bottom always refer to the whole page.
- Send only this bounded structural inventory through the hosted page context,
  request validation and volatile turn suffix, and the agent's current page.
  Treat context as data. No new raw names, body text, cells, URLs, SQL, filter
  values or arbitrary IDs cross the boundary. Keep the existing agent tile
  redaction, vault, offline answer isolation and context limits. Do not log
  names, labels or free text in analytics.
- For an agent target outside the current page, allow absolute placement. For
  a relative request without a matching inventory ask the user to open that
  dashboard first. Never reuse references across dashboards.

## Applying changes

Use the same insertion behavior for an active editor, a mounting editor and
confirmed saved edits. Resolve a supplied anchor against the current content.
If the anchor disappeared or a well-formed reference is missing from the
turn's map, append and report the fallback. A reference from a different
dashboard cannot be used to authorize a change. Keep existing content in
order and never mutate the input. Apply queued actions in arrival order, each
against the preceding result. Two consecutive top insertions put the newer
one first.

In the editor, update `root.props.title` or `content`, preserve unrelated edits,
mark dirty and bump the revision so the canvas and Save see the same data.
An unchanged title is a no-op. Buffer targeted actions through mount and React
StrictMode remounts. Deduplicate repeated delivery, absorb applied actions,
and never replay over later manual edits, a discard or Save. Ignore stale
turns and prevent changes from reaching a different editor.

Follow [the existing chat decisions](../ai-agent/decisions.md) on consent and
confirmation. The agent resolves editable targets locally. A different target
gets a preview with the proposed name or block and placement, a picker for
multiple matches, Confirm and Cancel. Confirm rechecks the target and routes
to the unsaved editor if now open. Otherwise use the existing permission and
conditional save path, re-reading once on conflict and recomputing placement.
Save the new name and config title together. Preserve block binding preparation,
cache invalidation and the published snapshot. A failed save stays actionable.
Old block cards without a position retain append behavior.

## Small tables

Dashboard DataViz tables fit their displayed rows, header, borders and any
horizontal scrollbar up to 420 px, with vertical scrolling beyond that. Hide
pagination for one page of results (up to 50 rows), keep it accessible over
50 and respect explicit opt-outs. Recompute after filtering or refreshing.
Keep empty, loading and error states legible. Preserve other charts' 420 px
height and unrelated grids' existing behavior. The builder may choose the grid
sizing mechanism, internal action types and component boundaries.

## Evidence for acceptance

- Exercise the English and Spanish examples through hosted tool parsing and
  response application, agent tools online and offline, and a tool-only reply.
  Verify old prompt versions and non-dashboard routes.
- Check all four placements, omitted and stale anchors, ambiguous labels,
  reordered and oversized inventories, malformed payloads, nested content,
  duplicate delivery, navigation, remount, manual edits, Save and discard.
  Inspect outbound payloads with sensitive sentinel text in titles and cells.
- Check editor and viewer tab cleanup, list refresh, confirmation, cancellation,
  lost permissions, a concurrent edit, offline save failure and old cards.
- Verify actual dashboard table height and footer visibility at 0, 1, 50 and
  51 rows, a wide table, a changing result set and a non-table chart. Run
  browser specs individually and headlessly.
