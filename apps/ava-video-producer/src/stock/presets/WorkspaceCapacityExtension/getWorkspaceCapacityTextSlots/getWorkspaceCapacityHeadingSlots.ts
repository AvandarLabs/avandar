import { prop } from "@avandar/utils";
import {
  withStockTextClearance,
  type StockTextNeighbors,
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

function _getAllowanceSlots(
  context: Readonly<WorkspaceCapacitySlotContext>,
  trayTopBounds: NonNullable<WrappedTextSlot["availableBounds"]>,
): WrappedTextSlot[] {
  const { currentAllowance, expandedAllowance } = context.input.allowances;
  const current = {
    ...getWorkspaceCapacityLabelSlot(
      context,
      ["allowances", "currentAllowance", "label"],
      `${currentAllowance.label}: ${currentAllowance.limit}`,
      geometry.allowance,
      "allowances.currentAllowance",
    ),
    availableBounds: trayTopBounds,
  };
  if (context.input.choice.decision !== "expand") {
    return [current];
  }
  return [
    current,
    {
      ...getWorkspaceCapacityLabelSlot(
        context,
        ["allowances", "expandedAllowance", "label"],
        `${expandedAllowance.label}: ${expandedAllowance.limit}`,
        geometry.allowance,
        "allowances.expandedAllowance",
      ),
      availableBounds: trayTopBounds,
    },
  ];
}

function _getHeadingRelations(
  allowanceIds: readonly string[],
): StockTextNeighbors[] {
  return [
    { slotId: "copy.workspace", below: ["copy.capacity", ...allowanceIds] },
    {
      slotId: "copy.capacity",
      above: ["copy.workspace"],
      right: allowanceIds,
      below: ["choice.label"],
    },
    ...allowanceIds.map((slotId) => {
      return {
        slotId,
        above: ["copy.workspace"],
        left: ["copy.capacity"],
        below: ["choice.label"],
      };
    }),
    {
      slotId: "choice.label",
      above: ["copy.capacity", ...allowanceIds],
      below: ["copy.retained"],
    },
    { slotId: "copy.retained", above: ["choice.label"] },
  ];
}

function _getRetainedSlot(
  context: Readonly<WorkspaceCapacitySlotContext>,
  availableBounds: NonNullable<WrappedTextSlot["availableBounds"]>,
): WrappedTextSlot {
  return {
    ...getWorkspaceCapacityLabelSlot(
      context,
      ["copy", "retained"],
      context.input.copy.retained,
      geometry.retained,
    ),
    availableBounds,
    ...getWorkspaceCapacityRoughGeometry(context, {
      shape: {
        item: "workspace-capacity-extension",
        slotId: "capacityTray",
        fieldPath: ["copy", "retained"],
        tokenPath: "sketch.shape",
      },
    }),
  };
}

/**
 * Declares top-band workspace, capacity, active allowance, choice, and
 * retained-work slots above the tray for `getWorkspaceCapacityTextSlots`.
 */
export function getWorkspaceCapacityHeadingSlots(
  context: Readonly<WorkspaceCapacitySlotContext>,
): readonly TextSlot[] {
  const availableBounds = {
    x: 0,
    y: 0,
    width: geometry.canvas.width,
    height: geometry.tray.topY - geometry.halfStroke,
  };
  const allowances = _getAllowanceSlots(context, availableBounds);
  const allowanceIds = allowances.map(prop("slotId"));
  const makeTop = (
    path: ReadonlyArray<string | number>,
    text: string,
    shape:
      | typeof geometry.workspace
      | typeof geometry.capacity
      | typeof geometry.choice,
  ): WrappedTextSlot => {
    return {
      ...getWorkspaceCapacityLabelSlot(context, path, text, shape),
      availableBounds,
    };
  };
  const slots: WrappedTextSlot[] = [
    makeTop(
      ["copy", "workspace"],
      context.input.copy.workspace,
      geometry.workspace,
    ),
    makeTop(
      ["copy", "capacity"],
      context.input.copy.capacity,
      geometry.capacity,
    ),
    ...allowances,
    makeTop(["choice", "label"], context.input.choice.label, geometry.choice),
    _getRetainedSlot(context, availableBounds),
  ];
  return withStockTextClearance(slots, _getHeadingRelations(allowanceIds));
}
