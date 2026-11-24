import { makeVideoShapeScalesFromSemanticTokens } from "../../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getChartMotionProgressBounds } from "../../legacy/getChartCounterRange";
import { WorkspaceCapacityTextGeometry as geometry } from "../WorkspaceCapacityTextGeometry";
import { getWorkspaceCapacityFooterSlots } from "./getWorkspaceCapacityFooterSlots";
import { getWorkspaceCapacityHeadingSlots } from "./getWorkspaceCapacityHeadingSlots";
import { getWorkspaceCapacityTabSlots } from "./getWorkspaceCapacityTabSlots";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { WorkspaceCapacitySlotContext } from "./getWorkspaceCapacitySlotHelpers";

function _isPendingArrivalSlot(slotId: string): boolean {
  return (
    slotId === "copy.example" ||
    slotId === "copy.pending" ||
    slotId.startsWith("requestedResources.")
  );
}

function _withUncertifiedTravel(
  slots: readonly TextSlot[],
  context: Readonly<WorkspaceCapacitySlotContext>,
): readonly TextSlot[] {
  const travel = getChartMotionProgressBounds(context.theme, "travel");
  const isOutsideUnit =
    !Number.isFinite(travel.minimum) ||
    !Number.isFinite(travel.maximum) ||
    travel.minimum < 0 ||
    travel.maximum > 1;
  if (!isOutsideUnit) {
    return slots;
  }
  const profile = context.theme.semantic.motion.easingProfile;
  const field =
    profile === "authored"
      ? "motion.travel.easing"
      : `motion.easingProfiles.${profile}`;
  const isExpand = context.input.choice.decision === "expand";
  const trayNeighbor = {
    item: "workspace-capacity-extension",
    slotId: "capacityTray",
    fieldPath: ["choice", "decision"],
    tokenPath: "sketch.shape",
  };
  const pendingNeighbor = {
    item: "workspace-capacity-extension",
    slotId: "requestedResources.0.tab",
    fieldPath: ["requestedResources", 0],
    tokenPath: "sketch.box",
  };
  return slots.map((slot) => {
    const isPending = _isPendingArrivalSlot(slot.slotId);
    if (!isExpand && !isPending) {
      return slot;
    }
    return {
      ...slot,
      unsupportedGeometry: "scale-arrive",
      unsupportedGeometryField: field,
      unsupportedNeighbors: [isPending ? pendingNeighbor : trayNeighbor],
    };
  });
}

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
  const slots = [
    ...getWorkspaceCapacityHeadingSlots(context),
    ...getWorkspaceCapacityFooterSlots(context),
    ...getWorkspaceCapacityTabSlots(context, tabCorner),
  ];
  return _withUncertifiedTravel(slots, context);
}
