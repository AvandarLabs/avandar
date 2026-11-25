import { propEq } from "@avandar/utils";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./KeyedRowZipper.schema";

/** Stock preset identity for Keyed Row Zipper slots and neighbors. */
export const KEYED_ROW_ZIPPER_ITEM = "keyed-row-zipper";
/** Half of the default 1 px stroke on row and missing-partner cards. */
export const BOX_HALF_STROKE = 0.5;
/** Width of every left, right, and missing-partner card. */
export const ROW_WIDTH = 416;
/** Height of every source and settled result row card. */
export const ROW_RESULT_HEIGHT = 60;
/** Height of every settled unmatched context row card. */
const ROW_CONTEXT_HEIGHT = 40;
/** Width of the facing key cell highlight strip. */
export const KEY_CELL_WIDTH = 156;
/** Height of the facing key cell highlight strip. */
export const KEY_CELL_HEIGHT = 22;
/** Top y-coordinate of row 0 in source and settled result stacks. */
export const ROW_START_Y = 154;
/** Vertical pitch between rows in source and settled result stacks. */
export const ROW_STEP_Y = 66;
/** Top y-coordinate of row 0 in the settled unmatched tray. */
export const TRAY_START_Y = 450;
/** Vertical pitch between rows in the settled unmatched tray. */
const TRAY_STEP_Y = 44;

/** Unsupported geometry diagnostic fields shared across zipper slots. */
export type KeyedRowZipperDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

/** Start and settled geometry for one left or right source row. */
export type JoinRowPose = {
  side: "left" | "right";
  index: number;
  row: Input["leftRows"][number];
  isContext: boolean;
  hasPartner: boolean;
  sourceX: number;
  targetX: number;
  sourceY: number;
  targetY: number;
  targetHeight: number;
};

type SlotDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  includeTravel?: boolean;
};

function _getSideRowPoses(
  input: Readonly<Input>,
  results: ReadonlyArray<Input["leftRows"][number]>,
  side: "left" | "right",
): JoinRowPose[] {
  const sourceRows = side === "left" ? input.leftRows : input.rightRows;
  const contexts = sourceRows.filter((candidate) => {
    return !results.some(propEq("key", candidate.key));
  });
  return sourceRows.map((row, index) => {
    const resultIndex = results.findIndex(propEq("key", row.key));
    const isContext = resultIndex < 0;
    const contextIndex = contexts.findIndex(propEq("key", row.key));
    const targetY = isContext
      ? TRAY_START_Y + contextIndex * TRAY_STEP_Y
      : ROW_START_Y + resultIndex * ROW_STEP_Y;
    return {
      side,
      index,
      row,
      isContext,
      hasPartner: input.rightRows.some(propEq("key", row.key)),
      sourceX: side === "left" ? 44 : 500,
      targetX: side === "left" ? 64 : 480,
      sourceY: ROW_START_Y + index * ROW_STEP_Y,
      targetY,
      targetHeight: isContext ? ROW_CONTEXT_HEIGHT : ROW_RESULT_HEIGHT,
    };
  });
}

/** Returns start and settled poses for every left and right source row. */
export function getJoinRowPoses(input: Readonly<Input>): {
  results: Array<Input["leftRows"][number]>;
  left: JoinRowPose[];
  right: JoinRowPose[];
} {
  const results = input.leftRows.filter((left) => {
    return (
      input.joinType === "left" || input.rightRows.some(propEq("key", left.key))
    );
  });
  return {
    results,
    left: _getSideRowPoses(input, results, "left"),
    right: _getSideRowPoses(input, results, "right"),
  };
}

/** Creates a canonical non-text neighbor identity for zipper diagnostics. */
export function createJoinNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: KEYED_ROW_ZIPPER_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/**
 * Returns rough-box and travel-easing diagnostics for one `KeyedRowZipper`
 * slot producer.
 */
export function getJoinSlotDiagnostic({
  theme,
  boxNeighbor,
  motionNeighbor,
  includeTravel = false,
}: Readonly<SlotDiagnosticOptions>): KeyedRowZipperDiagnostic | undefined {
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  const targetNeighbor = motionNeighbor ?? boxNeighbor;
  if (!includeTravel || !targetNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [targetNeighbor],
  });
}

/**
 * Translates a checked literal zipper slot and its local bounds to the current
 * frame-local row pose.
 */
export function translateRawJoinSlot(
  slot: SingleLineTextSlot,
  x: number,
  y: number,
): SingleLineTextSlot {
  const dx = x - slot.x;
  const dy = y - slot.y;
  return {
    ...slot,
    x,
    y,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + dx,
          y: slot.availableBounds.y + dy,
        }
      : undefined,
  };
}
