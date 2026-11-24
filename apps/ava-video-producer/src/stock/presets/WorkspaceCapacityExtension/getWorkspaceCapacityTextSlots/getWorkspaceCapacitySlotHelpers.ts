import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../WorkspaceCapacityExtension.schema";

/** Slot producer context for WorkspaceCapacityExtension slot helpers. */
export type WorkspaceCapacitySlotContext = StockTextSlotContext<Input>;

/** Authored geometry of one fixed-size WorkspaceCapacityExtension text slot. */
export type WorkspaceCapacitySlotShape = Readonly<{
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
}>;

/**
 * Builds one fixed-size wrapped text slot for
 * `getWorkspaceCapacityHeadingSlots`, `getWorkspaceCapacityFooterSlots`, and
 * `getWorkspaceCapacityTabSlots`.
 */
export function getWorkspaceCapacityLabelSlot(
  context: Readonly<WorkspaceCapacitySlotContext>,
  path: ReadonlyArray<string | number>,
  text: string,
  shape: WorkspaceCapacitySlotShape,
  slotId?: string,
): WrappedTextSlot {
  const slot = getStockLabelSlot(
    context.theme,
    "workspace-capacity-extension",
    path,
    text,
    shape.x,
    shape.y,
    shape.width,
    shape.fontSize,
    shape.maxLines,
  );
  return slotId ? { ...slot, slotId } : slot;
}

/**
 * Attaches rough-geometry diagnostics (box-first, then shape) for
 * `getWorkspaceCapacityHeadingSlots`, `getWorkspaceCapacityFooterSlots`, and
 * `getWorkspaceCapacityTabSlots`.
 */
export function getWorkspaceCapacityRoughGeometry(
  context: Readonly<WorkspaceCapacitySlotContext>,
  neighbors: Readonly<{ box?: TextSlotIdentity; shape?: TextSlotIdentity }>,
): Partial<WrappedTextSlot> {
  if (neighbors.box && context.theme.semantic.sketch.box.roughness) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedGeometryField: "sketch.box",
      unsupportedNeighbors: [neighbors.box],
    };
  }
  if (neighbors.shape && context.theme.semantic.sketch.shape.roughness) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedGeometryField: "sketch.shape",
      unsupportedNeighbors: [neighbors.shape],
    };
  }
  return {};
}
