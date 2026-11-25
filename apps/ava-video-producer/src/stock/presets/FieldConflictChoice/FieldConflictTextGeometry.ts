import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  CheckedWrappedTextSlotContext,
  SingleLineTextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./FieldConflictChoice.schema";

/** Stock preset identity for Field Conflict Choice slots and neighbors. */
export const FIELD_CONFLICT_ITEM = "field-conflict-choice";
/** Half of the default 1 px stroke on candidate surfaces and brackets. */
export const BOX_HALF_STROKE = 0.5;
/** Top y-coordinate of the first field lane. */
export const FIELD_Y_BASE = 106;
/** Vertical spacing between field lanes. */
export const FIELD_Y_STEP = 122;
/** Left lane x-coordinate for source 0 and settled chosen cards. */
export const CANDIDATE_LEFT_X = 44;
/** Right lane x-coordinate for source 1 and settled alternative cards. */
export const CANDIDATE_RIGHT_X = 500;
/** Resting y-offset of candidate cards below their field lane top. */
export const CANDIDATE_OFFSET_Y = 30;
/** Peak upward lift of a chosen candidate card during travel. */
export const CANDIDATE_LIFT_DY = 6;
/** Width of each candidate card surface. */
export const CANDIDATE_WIDTH = 416;
/** Height of each candidate card surface. */
export const CANDIDATE_HEIGHT = 66;
/** Corner radius of each candidate card before corner scaling. */
export const CANDIDATE_CORNER = 5;
/** Vertical offset of the choice rail or bracket top above the card top. */
export const CHOICE_MARK_OFFSET_Y = 5;
/** Total height of the selection bracket path. */
export const BRACKET_HEIGHT = 76;
/** Horizontal inward offset of the selection bracket tip from card `x`. */
export const BRACKET_RIGHT_INSET = 2;

/** Unsupported geometry diagnostic fields shared across conflict slots. */
export type FieldConflictDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type SlotDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  includeTravel?: boolean;
  includeReveal?: boolean;
};

/** Returns half of the scaled semantic emphasis stroke width. */
export function getConflictEmphasisHalf(theme: ResolvedVideoTheme): number {
  return (theme.semantic.stroke.emphasis * theme.semantic.stroke.scale) / 2;
}

/** Returns the highest outer y-coordinate reached by one field's graphics. */
export function getFieldTopGraphicY(
  field: Input["fields"][number],
  fieldY: number,
  decisionStyle: Input["decisionStyle"],
  theme: ResolvedVideoTheme,
): number {
  if (field.chosenSourceId === null) {
    return fieldY + CANDIDATE_OFFSET_Y - BOX_HALF_STROKE;
  }
  const peakMarkY =
    fieldY + CANDIDATE_OFFSET_Y - CANDIDATE_LIFT_DY - CHOICE_MARK_OFFSET_Y;
  const markHalf =
    decisionStyle === "sliding-rail"
      ? getConflictEmphasisHalf(theme)
      : BOX_HALF_STROKE;
  return peakMarkY - markHalf;
}

/** Returns the lowest outer y-coordinate of one field's resting graphics. */
export function getFieldBottomGraphicY(
  field: Input["fields"][number],
  fieldY: number,
  decisionStyle: Input["decisionStyle"],
): number {
  const cardBottom =
    fieldY + CANDIDATE_OFFSET_Y + CANDIDATE_HEIGHT + BOX_HALF_STROKE;
  if (field.chosenSourceId !== null && decisionStyle === "selection-bracket") {
    return (
      fieldY +
      CANDIDATE_OFFSET_Y -
      CHOICE_MARK_OFFSET_Y +
      BRACKET_HEIGHT +
      BOX_HALF_STROKE
    );
  }
  return cardBottom;
}

/** Creates a canonical non-text neighbor identity for conflict diagnostics. */
export function createConflictNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: FIELD_CONFLICT_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/**
 * Returns rough-box, rough-shape, and motion-easing diagnostics for one
 * `FieldConflictChoice` slot producer.
 */
export function getConflictSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionNeighbor,
  includeTravel = false,
  includeReveal = false,
}: Readonly<SlotDiagnosticOptions>): FieldConflictDiagnostic | undefined {
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  const kinds: Array<"travel" | "reveal"> = [
    ...(includeTravel ? (["travel"] as const) : []),
    ...(includeReveal ? (["reveal"] as const) : []),
  ];
  const targetNeighbor = motionNeighbor ?? shapeNeighbor ?? boxNeighbor;
  if (kinds.length === 0 || !targetNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds,
    neighbors: [targetNeighbor],
  });
}

/**
 * Translates a checked wrapped conflict slot and its bounds to the current
 * frame-local candidate or status pose.
 */
export function translateWrappedConflictSlot(
  slot: CheckedWrappedTextSlotContext,
  x: number,
  y: number,
): CheckedWrappedTextSlotContext {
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

/**
 * Translates a checked literal conflict value slot and its bounds to the
 * current frame-local candidate pose.
 */
export function translateRawConflictSlot(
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
