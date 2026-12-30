import { DataPageBlockFields } from "$/agent/dataPageBlocks/DataPageBlockFields.ts";
import type { ChatGeneratedDataPageBlock } from "$/types/chat.types.ts";

/** Parses and bounds an addDashboardBlock tool call. */
export function parseDataPageBlock(
  options: Readonly<{
    argsJson: string | undefined;
    allowedMapIds?: ReadonlySet<string>;
  }>,
): ChatGeneratedDataPageBlock | undefined {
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
  const result = DataPageBlockFields.parseDataPageBlockFields(parsed);
  if (result.kind !== "valid") {
    return undefined;
  }
  if (result.block.kind === "Map" && !allowedMapIds?.has(result.block.mapId)) {
    return undefined;
  }
  return result.block;
}
