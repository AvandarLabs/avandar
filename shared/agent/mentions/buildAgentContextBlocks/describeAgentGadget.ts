import {
  getAgentGadgetName,
  MAX_CASE_TYPE_FIELDS,
} from "$/agent/mentions/AgentGadgetContext.ts";
import {
  formatBlockSql,
  formatHiddenChartsLine,
  formatTileLine,
  formatTileTitle,
  inlineBlockText,
  quoteBlockText,
} from "$/agent/pageContext/agentBlockText.ts";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext.ts";
import type {
  ListedGadget,
  PlannedMention,
} from "$/agent/mentions/buildAgentContextBlocks/planAgentContextBlocks.ts";
import type { BlockRenderOptions } from "$/agent/pageContext/agentBlockText.ts";

function _quoted(text: string, render: BlockRenderOptions): string {
  return quoteBlockText(render.mask(text));
}

function _datasetText(
  context: Extract<AgentGadgetContext, { kind: "dataset" }>,
  render: BlockRenderOptions,
): string {
  const entry = render.aliases.find((candidate) => {
    return (
      candidate.kind === "dataset" &&
      candidate.datasetId === context.ref.gadgetId
    );
  });
  const name = _quoted(context.name, render);
  return entry
    ? `Dataset ${name} (query it as ${entry.alias})`
    : `Dataset ${name}, not queryable in this chat`;
}

function _mapText(
  context: Extract<AgentGadgetContext, { kind: "map" }>,
  render: BlockRenderOptions,
): string {
  const layers = context.layers.map((layer) => {
    const source = layer.sourceName
      ? ` from ${_quoted(layer.sourceName, render)}`
      : "";
    return `${_quoted(layer.name, render)}${source}`;
  });
  const name = `Map ${_quoted(context.name, render)}`;
  return layers.length > 0 ? `${name}, layers: ${layers.join("; ")}` : name;
}

function _conceptText(
  context: Extract<AgentGadgetContext, { kind: "concept" }>,
  render: BlockRenderOptions,
): string {
  const listed = context.fieldNames.slice(0, MAX_CASE_TYPE_FIELDS);
  const hiddenCount = context.fieldNames.length - listed.length;
  const fields = listed.map((field) => {
    return _quoted(field, render);
  });
  const more = hiddenCount > 0 ? `, and ${hiddenCount} more` : "";
  const name = `Case type ${_quoted(context.name, render)}`;
  return fields.length > 0
    ? `${name}, fields: ${fields.join(", ")}${more}`
    : name;
}

function _dashboardLines(
  context: Extract<ListedGadget, { kind: "dashboard" }>,
  render: BlockRenderOptions,
): string[] {
  const hiddenCount = context.hiddenTileCount ?? 0;
  const nested = [
    ...(context.tiles.length > 0 ? ["Charts on this dashboard:"] : []),
    ...context.tiles.map((tile, index) => {
      return formatTileLine(tile, index, render);
    }),
    ...(hiddenCount > 0 ? [formatHiddenChartsLine(hiddenCount)] : []),
  ];
  return [
    `Dashboard ${_quoted(context.name, render)}`,
    ...nested.map((line) => {
      return `   ${line}`;
    }),
  ];
}

function _tileText(
  context: Extract<AgentGadgetContext, { kind: "dashboard_tile" }>,
  render: BlockRenderOptions,
): string {
  const { tile } = context;
  const title = quoteBlockText(formatTileTitle(tile.title, render));
  const dashboardName = _quoted(context.dashboardName, render);
  const chartType = inlineBlockText(tile.chartType);
  const heading = `Chart ${title} on dashboard ${dashboardName} (${chartType})`;
  return tile.sql === ""
    ? heading
    : `${heading}: ${formatBlockSql(tile.sql, render.aliases)}`;
}

/**
 * Formats one gadget's description lines (first line plus nested lines) for
 * `buildAgentContextBlocks`.
 */
export function describeAgentGadget(
  context: ListedGadget,
  render: BlockRenderOptions,
): string[] {
  switch (context.kind) {
    case "dashboard":
      return _dashboardLines(context, render);
    case "dashboard_tile":
      return [_tileText(context, render)];
    case "dataset":
      return [_datasetText(context, render)];
    case "map":
      return [_mapText(context, render)];
    case "concept":
      return [_conceptText(context, render)];
    case "unavailable": {
      const name = getAgentGadgetName(context);
      return [`${name[0]?.toUpperCase()}${name.slice(1)}. You cannot see it.`];
    }
  }
}

/**
 * Formats a mention pointer's short text after redaction, for
 * `buildAgentContextBlocks`.
 */
export function formatMentionPointerText(
  item: Extract<PlannedMention, { kind: "pointer" }>,
  render: BlockRenderOptions,
): string {
  switch (item.pointer) {
    case "attached":
      return "attached above";
    case "not_described":
      return "mentioned, not described";
    case "page": {
      const name = _quoted(getAgentGadgetName(item.context), render);
      return `Dashboard ${name}, the dashboard on the current page`;
    }
  }
}
