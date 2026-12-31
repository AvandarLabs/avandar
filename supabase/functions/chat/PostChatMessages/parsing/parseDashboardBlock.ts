import { isPlainObject } from "@avandar/utils";
import { DashboardBlockFields } from "$/agent/dashboardBlocks/DashboardBlockFields.ts";
import { parseChatTitle } from "$/agent/dashboardBlocks/dashboardEditFieldHelpers.ts";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types.ts";

/** Parses and validates a `renameDashboard` tool call. */
export function parseDashboardRename(
  argsJson: string | undefined,
): { title: string } | undefined {
  if (!argsJson) {
    return undefined;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(argsJson);
  } catch {
    return undefined;
  }
  if (!isPlainObject(parsed)) {
    return undefined;
  }
  const keys = Object.keys(parsed);
  if (keys.length !== 1 || keys[0] !== "title") {
    return undefined;
  }
  const title = parseChatTitle(parsed.title);
  return title ? { title } : undefined;
}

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
