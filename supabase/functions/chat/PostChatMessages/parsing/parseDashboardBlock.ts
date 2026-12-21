import { parseDashboardBlockFields } from "$/agent/dashboardBlocks/DashboardBlockFields.ts";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types.ts";

/** Parses and bounds an addDashboardBlock tool call. */
export function parseDashboardBlock(
  argsJson: string | undefined,
): ChatGeneratedDashboardBlock | undefined {
  if (!argsJson) {
    return undefined;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(argsJson);
  } catch {
    return undefined;
  }
  const result = parseDashboardBlockFields(parsed);
  return result.kind === "valid" ? result.block : undefined;
}

