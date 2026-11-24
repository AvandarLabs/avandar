import { makeVideoShapeScalesFromSemanticTokens } from "../../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { WorkspaceCapacityTextGeometry as geometry } from "../WorkspaceCapacityTextGeometry";
import { getWorkspaceCapacityFooterSlots } from "./getWorkspaceCapacityFooterSlots";
import { getWorkspaceCapacityHeadingSlots } from "./getWorkspaceCapacityHeadingSlots";
import { getWorkspaceCapacityTabSlots } from "./getWorkspaceCapacityTabSlots";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { WorkspaceCapacitySlotContext } from "./getWorkspaceCapacitySlotHelpers";

/**
 * Declares every enabled WorkspaceCapacityExtension text slot in its fixed or
 * tab-local frame for `workspaceCapacityExtensionContract` and
 * `WorkspaceCapacityExtension`.
 */
export function getWorkspaceCapacityTextSlots(
  context: Readonly<WorkspaceCapacitySlotContext>,
): readonly TextSlot[] {
  const scales = makeVideoShapeScalesFromSemanticTokens(context.theme.semantic);
  const tabCorner = scales.corner(geometry.tabs.corner);
  return [
    ...getWorkspaceCapacityHeadingSlots(context),
    ...getWorkspaceCapacityFooterSlots(context),
    ...getWorkspaceCapacityTabSlots(context, tabCorner),
  ];
}
