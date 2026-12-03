import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getServicePanelThemeMetrics,
  getServicePanelTimelineFromTheme,
} from "../ServiceablePanelSwapTextGeometry";
import { getServicePanelCaptionSlots } from "./getServicePanelCaptionSlots";
import { getServicePanelClearanceRelations } from "./getServicePanelClearanceRelations";
import { getServicePanelModuleSlots } from "./getServicePanelModuleSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ServiceablePanelSwap.schema";

/**
 * Declares every caption, worker, module, and replacement text slot for
 * `serviceable-panel-swap` with full-timeline 2D obstacle and neighbor bounds.
 */
export function getServiceablePanelSwapTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context = {
    input,
    theme,
    timeline: getServicePanelTimelineFromTheme(input, theme),
    metrics: getServicePanelThemeMetrics(theme, input.enclosure),
  };
  const slots = [
    ...getServicePanelCaptionSlots(context),
    ...getServicePanelModuleSlots(context),
  ];
  return [
    ...withStockTextClearance(slots, getServicePanelClearanceRelations()),
  ];
}
