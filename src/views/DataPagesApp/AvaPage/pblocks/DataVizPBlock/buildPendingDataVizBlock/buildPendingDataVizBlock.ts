import { buildPendingDataPageBlock } from "@/views/DataPagesApp/AvaPage/pblocks/buildPendingDataPageBlock/buildPendingDataPageBlock";
import type { ChatGeneratedDataPageBlock } from "$/types/chat.types";
import type { AvaPageData } from "@/views/DataPagesApp/AvaPage/AvaPage.types";

/**
 * @deprecated Prefer `buildPendingDataPageBlock`. Kept for existing tests.
 */
export function buildPendingDataVizBlock(
  block: Extract<ChatGeneratedDataPageBlock, { kind: "DataViz" }>,
): AvaPageData["content"][number] {
  return buildPendingDataPageBlock(block);
}
