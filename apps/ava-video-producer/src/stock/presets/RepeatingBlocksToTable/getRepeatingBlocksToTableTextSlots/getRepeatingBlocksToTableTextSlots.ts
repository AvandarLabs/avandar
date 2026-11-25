import { getStockTextPaint } from "../../../primitives/stockTextSlots";
import { getBlocksThemeMetrics } from "../RepeatingBlocksTextGeometry";
import { getBlocksCellSlots } from "./getBlocksCellSlots";
import { getBlocksHeaderSlots } from "./getBlocksHeaderSlots";
import { getBlocksIdentitySlots } from "./getBlocksIdentitySlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";

/**
 * Declares every painted text slot for `repeating-blocks-to-table` across
 * source, sliding, and table-settled poses.
 *
 * Consumed by `repeatingBlocksToTableContract` for Node preflight and checked
 * SVG rendering.
 */
export function getRepeatingBlocksToTableTextSlots(
  options: Readonly<{ input: Input; theme: ResolvedVideoTheme }>,
): TextSlot[] {
  const { input, theme } = options;
  const metrics = getBlocksThemeMetrics(theme);
  const headerSlots = getBlocksHeaderSlots(input, theme);
  const sourcePaint = getStockTextPaint(headerSlots[1]);
  const sourceCopyBottom = sourcePaint ? sourcePaint.yMax : 0;
  return [
    ...headerSlots,
    ...getBlocksIdentitySlots(input, theme, sourceCopyBottom),
    ...getBlocksCellSlots(input, theme, metrics),
  ];
}
