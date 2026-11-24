import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./DocumentRegionDriftCheck.schema";

/** Stock preset identity for Document Region Drift Check slots. */
export const DOCUMENT_DRIFT_ITEM = "document-region-drift-check";
/** Half of the default 1 px stroke on page outlines and text-line rules. */
export const BOX_HALF_STROKE = 0.5;
/** Left x-coordinate of the stationary saved page outline. */
export const SAVED_PAGE_X = 52;
/** Top y-coordinate of the stationary saved page outline. */
export const SAVED_PAGE_Y = 180;
/** Initial left x-coordinate of the entering current page outline. */
export const CURRENT_PAGE_START_X = 608;
/** Settled left x-coordinate of the current page outline. */
export const CURRENT_PAGE_SETTLED_X = 508;
/** Initial top y-coordinate of the entering current page outline. */
export const CURRENT_PAGE_START_Y = 196;
/** Settled top y-coordinate of the current page outline. */
export const CURRENT_PAGE_SETTLED_Y = 180;
/** Width of both page outline boxes. */
export const PAGE_WIDTH = 300;
/** Height of both page outline boxes. */
export const PAGE_HEIGHT = 200;
/** Centerline y-coordinate of the bottommost page text rule (`180+26+3*34`). */
export const LAST_TEXT_RULE_Y = 308;
/** Left x-coordinate of both horizontal comparison strokes (`M456 y h36`). */
export const COMPARE_STROKE_LEFT_X = 456;
/** Right x-coordinate of both horizontal comparison strokes (`456 + 36`). */
export const COMPARE_STROKE_RIGHT_X = 492;
/** Centerline y-coordinate of the header comparison stroke. */
export const COMPARE_HEADER_Y = 412;
/** Centerline y-coordinate of the fingerprint comparison stroke. */
export const COMPARE_FINGERPRINT_Y = 446;

/** Unsupported geometry diagnostic fields shared across drift slots. */
export type DocumentDriftDiagnostic = Pick<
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
  includeEntrance?: boolean;
};

/** Returns true when saved and current headers and fingerprints match. */
export function isDriftInputMatched(input: Readonly<Input>): boolean {
  return (
    input.saved.header === input.current.header &&
    input.saved.fingerprint === input.current.fingerprint
  );
}

/** Returns half of one scaled semantic stroke token width. */
export function getDriftStrokeHalf(
  theme: ResolvedVideoTheme,
  token: "outline" | "emphasis",
): number {
  return (theme.semantic.stroke[token] * theme.semantic.stroke.scale) / 2;
}

/** Outer top edge of the saved or current page and its highlighted region. */
export function getDriftPageTopY(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  side: "saved" | "current",
): number {
  const pageY = side === "saved" ? SAVED_PAGE_Y : CURRENT_PAGE_SETTLED_Y;
  const outlineHalf = getDriftStrokeHalf(theme, "outline");
  const regionTop = pageY + input.saved.box[1] * 2 - outlineHalf;
  return Math.min(pageY - BOX_HALF_STROKE, regionTop);
}

/** Outer bottom edge of the saved or entering current page and region. */
export function getDriftPageBottomY(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  side: "saved" | "current",
): number {
  const pageY = side === "saved" ? SAVED_PAGE_Y : CURRENT_PAGE_START_Y;
  const outlineHalf = getDriftStrokeHalf(theme, "outline");
  const regionBottom = pageY + input.saved.box[3] * 2 + outlineHalf;
  return Math.max(pageY + PAGE_HEIGHT + BOX_HALF_STROKE, regionBottom);
}

/** Creates a canonical non-text neighbor identity for drift diagnostics. */
export function createDriftNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: DOCUMENT_DRIFT_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/**
 * Returns rough-box, rough-shape, and motion-easing diagnostics for one
 * `DocumentRegionDriftCheck` slot producer.
 */
export function getDriftSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionNeighbor,
  includeTravel = false,
  includeReveal = false,
  includeEntrance = false,
}: Readonly<SlotDiagnosticOptions>): DocumentDriftDiagnostic | undefined {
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
  const kinds: Array<"travel" | "reveal" | "entrance"> = [
    ...(includeTravel ? (["travel"] as const) : []),
    ...(includeReveal ? (["reveal"] as const) : []),
    ...(includeEntrance ? (["entrance"] as const) : []),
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
