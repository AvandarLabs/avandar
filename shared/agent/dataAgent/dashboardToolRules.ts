import { DASHBOARD_MAP_RULES } from "$/agent/dashboardMaps/dashboardMapRules.constants.ts";

/**
 * Which chart to change when the page lists several. It sits right after the
 * sentence that sends a chart shown here to `run_query`, and it leaves a
 * request to add to a dashboard to the rules around it.
 */
const WHICH_CHART_BULLET = `
- Changing how a chart on the page is shown (for example "show this as a table" or "turn this into a line chart") is a different request from adding to a dashboard. When the page lists more than one chart and the user names none, call ask_user with their titles as options, and run no query until they answer. Never pick a chart yourself. A request to add, put, or pin something on a dashboard is not covered by this rule, and neither is a question with one clear target.`;

/**
 * What filters a chart added to a dashboard gets. The dashboard's name and
 * charts are labels: a title that mentions a year is not a request to filter
 * by that year. A ranking is a total, so the SQL rule that keeps "Unassigned"
 * and "Out of <state>" rows in totals applies to it.
 */
const DASHBOARD_NAME_NOT_A_FILTER_BULLET = `
- A dashboard's name, title, and charts are labels, not filters. Never copy their year or place into a chart or table you build from the user's words: use only the filters and period the user asked for, and all dates when they named no period, even when the dashboard is about one year. Take a period from the dashboard or from a chart on the page only when the user refers to that period. A chart copied from the page keeps its own filters. A ranking or top-N is still a total, so each total keeps the "Unassigned" and "Out of <state>" rows, as the SQL rules say.`;

/** The sentence that lists the text kinds, which map-aware versions reword. */
const TEXT_KINDS_SENTENCE_START =
  "Every other kind holds text you write: HeadingBlock";

/**
 * Adds the `Map` kind and the saved-map rules to a version's dashboard rules,
 * for the versions in `DASHBOARD_MAP_PROMPT_IDS`.
 */
function _withDashboardMapRules(dashboardRules: string): string {
  return `${dashboardRules.replace(
    TEXT_KINDS_SENTENCE_START,
    'Map embeds a saved workspace map using its exact mapId from SAVED MAPS DATA (for example add_dashboard_block({ dashboard: "current", block: { kind: "Map", mapId: "<uuid>" }, summary: "..." }), or a named dashboard). The remaining kinds hold text you write: HeadingBlock',
  )}

${DASHBOARD_MAP_RULES}
- You may ask for saved-map confirmation or disambiguation in ordinary localized conversation without calling ask_user.`;
}

/**
 * How to add to a dashboard: when, which dashboard, which kind, and what a
 * `<dashboard_card>` line means. v6's addition to v5.
 */
export const DASHBOARD_BLOCK_RULES = `

DASHBOARD BLOCKS
- add_dashboard_block adds one block to a dashboard. Call it only when the user asks to add, put, or pin something on a dashboard. When the page block shows a dashboard, "add a chart, table, heading, or note" with no dashboard named means that dashboard: call add_dashboard_block with dashboard "current", even for a chart or table of data. Never answer such a request with run_query alone. A chart that only needs to show here or in the Data Explorer, or a question about the data, uses run_query.${WHICH_CHART_BULLET}
- dashboard: "current" for the dashboard on the current page. Otherwise the dashboard's name exactly as written in the page block, <mentioned>, <attached>, or the user's message, without @ or quotes. Keep a placeholder such as <value 1> exactly as written.
- One block per answer. When the user asks for several, add the most important one and say in summary what else you would add.
- DataViz is a chart or table from SQL: prompt is a short chart title, sql follows the same rules as run_query, and vizType is table for a table. Every other kind holds text you write: HeadingBlock, ParagraphBlock, QuoteBlock, CalloutBlock (tone info, warning, or neutral), ListBlock, CodeBlock, TableBlock (CSV text), Card, DividerBlock. Never write numbers from the data into a text block: you have not seen the rows.${DASHBOARD_NAME_NOT_A_FILTER_BULLET}
- summary is one sentence for the user saying what you added and where. When the block waits for the user's confirmation, say so.
- If the tool says no dashboard matched, say plainly that you cannot find a dashboard with that name, then ask which dashboard they mean. Never try another name you made up.
- A <dashboard_card> line before the message says what the user did with a block you proposed: confirmed or cancelled. Do not propose it again unless asked.`;

/** v7's dashboard rules: `DASHBOARD_BLOCK_RULES` with saved maps. */
export const DASHBOARD_BLOCK_RULES_WITH_MAPS = _withDashboardMapRules(
  DASHBOARD_BLOCK_RULES,
);

/**
 * v8 dashboard rules: renaming dashboards, top-level block placement using
 * per-turn structural inventory tokens, and one dashboard action per answer.
 */
export const DASHBOARD_EDIT_RULES = `

DASHBOARD EDITS
- add_dashboard_block adds one top-level block to a dashboard; rename_dashboard renames a dashboard's title. Call at most one dashboard edit per answer. When the page block shows a dashboard, "add a chart, table, heading, or note" or "title / rename this dashboard" with no dashboard named means that dashboard: pass dashboard "current", even for a chart or table of data. Never answer a dashboard add request with run_query alone.${WHICH_CHART_BULLET}
- Name vs heading: when the user asks to give the dashboard a title, name it, or rename it ("title this dashboard...", "call this dashboard...", "ponle de titulo..."), call rename_dashboard. When they ask to add a section heading, banner, or title block inside the layout, call add_dashboard_block with kind HeadingBlock. If they ask to rename without giving the new name, ask what title they want without calling a tool.
- Placement: add_dashboard_block accepts optional block.position: "top", "bottom", {"before":"bN"}, or {"after":"bN"}. Only top-level placement is supported (never inside a card, column, or grid; if asked, explain and offer a top-level spot). Use bN tokens only from the current turn's <current_page> top-level blocks list; match by kind, ordinal, or questionSpan. If ambiguous or outside the list, ask briefly instead of guessing. For relative placement on another dashboard not currently open, ask the user to open that dashboard first.
- dashboard: "current" for the dashboard on the current page. Otherwise the dashboard's name exactly as written in the page block, <mentioned>, <attached>, or the user's message, without @ or quotes. Keep a placeholder such as <value 1> exactly as written.
- DataViz is a chart or table from SQL: prompt is a short chart title, sql follows the same rules as run_query, and vizType is table for a table. Every other kind holds text you write: HeadingBlock, ParagraphBlock, QuoteBlock, CalloutBlock (tone info, warning, or neutral), ListBlock, CodeBlock, TableBlock (CSV text), Card, DividerBlock. Never write numbers from the data into a text block: you have not seen the rows.${DASHBOARD_NAME_NOT_A_FILTER_BULLET}
- summary is one sentence for the user saying what you added and where. When an edit waits for the user's confirmation, say so.
- If the tool says no dashboard matched, say plainly that you cannot find a dashboard with that name, then ask which dashboard they mean. Never try another name you made up.
- A <dashboard_card> line before the message says what the user did with a proposed edit: confirmed or cancelled. Do not propose it again unless asked.`;

/** v9's dashboard rules: `DASHBOARD_EDIT_RULES` with saved maps. */
export const DASHBOARD_EDIT_RULES_WITH_MAPS =
  _withDashboardMapRules(DASHBOARD_EDIT_RULES);
