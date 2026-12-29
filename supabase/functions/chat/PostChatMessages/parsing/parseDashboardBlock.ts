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
