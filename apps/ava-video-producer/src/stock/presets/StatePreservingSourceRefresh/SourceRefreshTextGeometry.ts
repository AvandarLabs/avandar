import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  CheckedWrappedTextSlotContext,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./StatePreservingSourceRefresh.schema";

/** Stock preset identity for State-Preserving Source Refresh slots. */
export const SOURCE_REFRESH_ITEM = "state-preserving-source-refresh";
/** Half of the default 1 px stroke on record rows and human-pinned boxes. */
export const BOX_HALF_STROKE = 0.5;
/** Left x-coordinate of each outer record row rectangle. */
export const ROW_X = 50;
/** Top y-coordinate of the first record row rectangle. */
export const ROW_Y_BASE = 112;
/** Vertical spacing between record row rectangles. */
export const ROW_Y_STEP = 106;
/** Width of each outer record row rectangle. */
export const ROW_WIDTH = 860;
/** Height of each outer record row rectangle. */
export const ROW_HEIGHT = 98;
/** Corner radius of each outer record row before corner scaling. */
export const ROW_CORNER = 6;
/** X-coordinate of the vertical divider left of each human-pinned box. */
export const DIVIDER_X = 598;
/** Left x-coordinate of each human-pinned region rectangle. */
export const HUMAN_BOX_X = 610;
/** Vertical offset of each human-pinned region below its row top. */
export const HUMAN_BOX_OFFSET_Y = 5;
/** Width of each human-pinned region rectangle. */
export const HUMAN_BOX_WIDTH = 290;
/** Height of each human-pinned region rectangle. */
export const HUMAN_BOX_HEIGHT = 88;
/** Vertical slide distance of an incoming source label (`61 - 22`). */
export const SOURCE_SLIDE_DELTA_Y = 39;
/** Horizontal and vertical vertices of the write-count pencil icon path. */
export const PENCIL_BOUNDS = {
  xMin: 718,
  xMax: 737,
  yMin: 547,
  yMax: 566,
} as const;

/** Unsupported geometry diagnostic fields shared across refresh slots. */
export type SourceRefreshDiagnostic = Pick<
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

/** Returns half of the scaled semantic default stroke width. */
export function getRefreshStrokeHalf(theme: ResolvedVideoTheme): number {
  return (theme.semantic.stroke.default * theme.semantic.stroke.scale) / 2;
}

/**
 * Returns the exact SVG miter-expanded outer bounds of the write-count pencil
 * icon path (`strokeLinejoin="miter"`, `strokeMiterlimit="4"`).
 */
export function getPencilOuterBounds(theme: ResolvedVideoTheme): Readonly<{
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}> {
  const strokeHalf = getRefreshStrokeHalf(theme);
  const acuteMiter = strokeHalf * (Math.sqrt(53) / 5);
  const rightAngleMiter = strokeHalf * Math.SQRT2;
  return {
    xMin: PENCIL_BOUNDS.xMin - acuteMiter,
    xMax: PENCIL_BOUNDS.xMax + rightAngleMiter,
    yMin: PENCIL_BOUNDS.yMin - rightAngleMiter,
    yMax: PENCIL_BOUNDS.yMax + acuteMiter,
  };
}

/** Counts records whose derived label changes or is missing from source. */
export function getRefreshWriteCount(input: Readonly<Input>): number {
  return input.records.filter((record) => {
    return (
      input.sourceRows.find(({ id }) => {
        return id === record.id;
      })?.label !== record.label
    );
  }).length;
}

/** Creates a canonical non-text neighbor identity for refresh diagnostics. */
export function createRefreshNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: SOURCE_REFRESH_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/**
 * Returns rough-box, rough-shape, and motion-easing diagnostics for one
 * `StatePreservingSourceRefresh` slot producer.
 */
export function getRefreshSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionNeighbor,
  includeTravel = false,
  includeReveal = false,
}: Readonly<SlotDiagnosticOptions>): SourceRefreshDiagnostic | undefined {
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
 * Translates a checked wrapped refreshed-source slot and its bounds to the
 * label's current vertical slide position.
 */
export function translateWrappedRefreshSlot(
  slot: CheckedWrappedTextSlotContext,
  y: number,
): CheckedWrappedTextSlotContext {
  const dy = y - slot.y;
  return {
    ...slot,
    y,
    availableBounds: slot.availableBounds
      ? { ...slot.availableBounds, y: slot.availableBounds.y + dy }
      : undefined,
  };
}
