import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { withStockTextClearance } from "../../../primitives/stockTextSlots";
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

type TabCollection = "existingResources" | "requestedResources";

function _withTabBounds(
  context: Readonly<WorkspaceCapacitySlotContext>,
  slot: WrappedTextSlot,
  collection: TabCollection,
  index: number,
  tabCorner: number,
): WrappedTextSlot {
  const { tabs, halfStroke } = geometry;
  const inset =
    halfStroke +
    getRoundedRectInsetFromTextSlot({
      slot,
      width: tabs.width,
      height: tabs.height,
      radius: tabCorner,
      stroke: halfStroke,
    });
  return {
    ...slot,
    availableBounds: {
      x: inset,
      y: halfStroke,
      width: tabs.width - 2 * inset,
      height: tabs.height - 2 * halfStroke,
    },
    ...getWorkspaceCapacityRoughGeometry(context, {
      box: {
        item: "workspace-capacity-extension",
        slotId: `${collection}.${index}.tab`,
        fieldPath: [collection, index],
        tokenPath: "sketch.box",
      },
    }),
  };
}

type TabDescriptor = Readonly<{
  collection: TabCollection;
  index: number;
  badgeNumber: number;
  label: string;
  tabCorner: number;
}>;

function _getOneTabSlots(
  context: Readonly<WorkspaceCapacitySlotContext>,
  tab: TabDescriptor,
): readonly TextSlot[] {
  const { collection, index, badgeNumber, label, tabCorner } = tab;
  const badgeId = `${collection}.${index}.badge`;
  const badge = _withTabBounds(
    context,
    getWorkspaceCapacityLabelSlot(
      context,
      [collection, index],
      String(badgeNumber),
      geometry.tabBadge,
      badgeId,
    ),
    collection,
    index,
    tabCorner,
  );
  if (!context.input.showResourceLabels) {
    return [badge];
  }
  const labelId = `${collection}.${index}.label`;
  const name = _withTabBounds(
    context,
    getWorkspaceCapacityLabelSlot(
      context,
      [collection, index, "label"],
      label,
      geometry.tabLabel,
      labelId,
    ),
    collection,
    index,
    tabCorner,
  );
  return withStockTextClearance(
    [badge, name],
    [
      { slotId: badgeId, below: [labelId] },
      { slotId: labelId, above: [badgeId] },
    ],
  );
}

/**
 * Declares tab-local numeric badge and optional resource label slots for all
 * existing and requested tabs in `getWorkspaceCapacityTextSlots`.
 */
export function getWorkspaceCapacityTabSlots(
  context: Readonly<WorkspaceCapacitySlotContext>,
  tabCorner: number,
): readonly TextSlot[] {
  const existing = context.input.existingResources.flatMap(
    (resource, index) => {
      return _getOneTabSlots(context, {
        collection: "existingResources",
        index,
        badgeNumber: index + 1,
        label: resource.label,
        tabCorner,
      });
    },
  );
  const offset = context.input.existingResources.length;
  const requested = context.input.requestedResources.flatMap(
    (resource, index) => {
      return _getOneTabSlots(context, {
        collection: "requestedResources",
        index,
        badgeNumber: offset + index + 1,
        label: resource.label,
        tabCorner,
      });
    },
  );
  return [...existing, ...requested];
}
