import { match } from "ts-pattern";
import { DashboardBlockFields } from "$/agent/dashboardBlocks/DashboardBlockFields.ts";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types.ts";

/** Parses and bounds an addDashboardBlock tool call. */
export function parseDashboardBlock(
  options: Readonly<{
    argsJson: string | undefined;
    allowedMapIds?: ReadonlySet<string>;
  }>,
): ChatGeneratedDashboardBlock | undefined {
  const { argsJson, allowedMapIds } = options;
  if (!argsJson) {
    return undefined;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(argsJson);
  } catch {
    return undefined;
  }
  const result = DashboardBlockFields.parseDashboardBlockFields(parsed);
  if (result.kind !== "valid") {
    return undefined;
  }
  if (result.block.kind === "Map" && !allowedMapIds?.has(result.block.mapId)) {
    return undefined;
  }
  return result.block;
}

/** Builds the user-facing summary for a dashboard block response. */
export function dashboardBlockSummary(
  block: ChatGeneratedDashboardBlock,
): string {
  return match(block)
    .with({ kind: "DataViz" }, ({ prompt, vizType }) => {
      return `Added "${prompt}" to your dashboard as a ${vizType}.`;
    })
    .with({ kind: "HeadingBlock" }, ({ text }) => {
      return `Added a heading: "${text}".`;
    })
    .with({ kind: "ParagraphBlock" }, () => {
      return "Added a paragraph to your dashboard.";
    })
    .with({ kind: "QuoteBlock" }, () => {
      return "Added a quote to your dashboard.";
    })
    .with({ kind: "DividerBlock" }, () => {
      return "Added a divider to your dashboard.";
    })
    .with({ kind: "CalloutBlock" }, ({ title }) => {
      return `Added a callout: "${title}".`;
    })
    .with({ kind: "ListBlock" }, ({ items }) => {
      return `Added a list with ${items.length} item(s) to your dashboard.`;
    })
    .with({ kind: "CodeBlock" }, () => {
      return "Added a code block to your dashboard.";
    })
    .with({ kind: "TableBlock" }, () => {
      return "Added a table to your dashboard.";
    })
    .with({ kind: "Card" }, ({ title }) => {
      return `Added a card: "${title}".`;
    })
    .with({ kind: "Map" }, () => {
      return "Added a map to your dashboard.";
    })
    .exhaustive();
}
