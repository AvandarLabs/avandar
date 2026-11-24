import {
  getStockTextPaint,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import { WorkspaceCapacityTextGeometry as geometry } from "../WorkspaceCapacityTextGeometry";
import {
  getWorkspaceCapacityLabelSlot,
  getWorkspaceCapacityRoughGeometry,
  type WorkspaceCapacitySlotContext,
} from "./getWorkspaceCapacitySlotHelpers";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

function _getOverlappingPendingTabIndex(
  context: Readonly<WorkspaceCapacitySlotContext>,
  slot: WrappedTextSlot,
  requestX: number,
): number {
  const paint = getStockTextPaint(slot);
  if (!paint) {
    return -1;
  }
  return context.input.requestedResources.findIndex((_, index) => {
    const left = requestX + index * geometry.tabs.strideX - geometry.halfStroke;
    const right = left + geometry.tabs.width + 2 * geometry.halfStroke;
    return paint.xMax > left && paint.xMin < right;
  });
}

function _getExampleSlot(
  context: Readonly<WorkspaceCapacitySlotContext>,
  requestX: number,
): WrappedTextSlot {
  const slot = getWorkspaceCapacityLabelSlot(
    context,
    ["copy", "example"],
    context.input.copy.example,
    geometry.example,
  );
  const overlapIndex = _getOverlappingPendingTabIndex(context, slot, requestX);
  const top =
    overlapIndex >= 0
      ? geometry.tabs.arrivalStartY + geometry.tabs.height + geometry.halfStroke
      : geometry.tray.bottomY + geometry.halfStroke;
  return {
    ...slot,
    availableBounds: {
      x: 0,
      y: top,
      width: geometry.canvas.width,
      height: geometry.canvas.height - top,
    },
    ...(overlapIndex >= 0
      ? getWorkspaceCapacityRoughGeometry(context, {
          box: {
            item: "workspace-capacity-extension",
            slotId: `requestedResources.${overlapIndex}.tab`,
            fieldPath: ["requestedResources", overlapIndex],
            tokenPath: "sketch.box",
          },
        })
      : {}),
  };
}

function _getPendingSlot(
  context: Readonly<WorkspaceCapacitySlotContext>,
  requestX: number,
): WrappedTextSlot {
  const top = geometry.tray.bottomY + geometry.halfStroke;
  return {
    ...getWorkspaceCapacityLabelSlot(
      context,
      ["copy", "pending"],
      context.input.copy.pending,
      geometry.pending(requestX),
    ),
    availableBounds: {
      x: 0,
      y: top,
      width: requestX - geometry.pendingConnectorGap,
      height: geometry.canvas.height - top,
    },
    ...getWorkspaceCapacityRoughGeometry(context, {
      shape: {
        item: "workspace-capacity-extension",
        slotId: "pendingLink",
        fieldPath: ["copy", "pending"],
        tokenPath: "sketch.shape",
      },
    }),
  };
}

/**
 * Declares the footer disclaimer and pending request caption below the tray
 * for `getWorkspaceCapacityTextSlots`.
 */
export function getWorkspaceCapacityFooterSlots(
  context: Readonly<WorkspaceCapacitySlotContext>,
): readonly TextSlot[] {
  const requestX =
    geometry.tabs.startX +
    context.input.existingResources.length * geometry.tabs.strideX;
  return withStockTextClearance(
    [_getExampleSlot(context, requestX), _getPendingSlot(context, requestX)],
    [
      { slotId: "copy.example", above: ["copy.pending"] },
      { slotId: "copy.pending", below: ["copy.example"] },
    ],
  );
}
