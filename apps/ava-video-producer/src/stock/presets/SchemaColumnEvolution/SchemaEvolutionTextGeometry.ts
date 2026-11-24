import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  CheckedWrappedTextSlotContext,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SchemaColumnEvolution.schema";

/** Stock preset identity for Schema Column Evolution slots and neighbors. */
export const SCHEMA_EVOLUTION_ITEM = "schema-column-evolution";
/** Initial x-origin of the table before column expansion starts. */
export const TABLE_INITIAL_X = 190;
/** Settled x-origin of the expanded table from frame 48 onward. */
export const TABLE_SETTLED_X = 80;
/** Width of the original header and pre-expansion row body. */
export const TABLE_ORIGINAL_WIDTH = 520;
/** Width of the added header and expanded row extension. */
export const TABLE_ADDED_WIDTH = 260;
/** Full settled width of an expanded row body (520 + 260). */
export const TABLE_EXPANDED_WIDTH = TABLE_ORIGINAL_WIDTH + TABLE_ADDED_WIDTH;
/** Top y-coordinate of the table header boxes. */
export const HEADER_Y = 145;
/** Height of the table header boxes. */
export const HEADER_HEIGHT = 65;
/** Half of the default 1 px stroke on header and row `StockRect` boxes. */
export const BOX_HALF_STROKE = 0.5;
/** Outer top edge of the table header border (145 - 0.5). */
export const HEADER_TOP_OUTER_Y = HEADER_Y - BOX_HALF_STROKE;
/** Top y-coordinate of the first earlier-record row. */
export const ROW_START_Y = 220;
/** Vertical pitch between consecutive record rows. */
export const ROW_PITCH = 65;
/** Height of each record row `StockRect`. */
export const ROW_HEIGHT = 60;
/** Vertical offset applied to the entering later row at frame 93. */
export const LATER_ROW_ENTRY_OFFSET_Y = 38;
/** Horizontal offset of `data-later-notch` relative to the row x-origin. */
export const LATER_NOTCH_OFFSET_X = -8;

const EXPANSION_START_FRAME = 12;
const EXPANSION_DURATION_FRAMES = 36;
const MISSING_REVEAL_START_FRAME = 49;
const LATER_ENTRY_START_FRAME = 93;
const LATER_ENTRY_DURATION_FRAMES = 39;
const LATER_CAPTION_START_FRAME = 132;

/** Unsupported geometry diagnostic fields shared across evolution slots. */
export type SchemaEvolutionDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type SlotDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  neighbor: TextSlotIdentity;
  includeBox?: boolean;
  includeShape?: boolean;
  includeTravel?: boolean;
  includeReveal?: boolean;
  includeExpansionTempo?: boolean;
  includeLaterTempo?: boolean;
};

/** Creates a canonical non-text neighbor identity for evolution diagnostics. */
export function createSchemaEvolutionNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: SCHEMA_EVOLUTION_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Half of the scaled `stroke.emphasis` width for `data-later-notch`. */
export function getSchemaEvolutionEmphasisStrokeHalf(
  theme: ResolvedVideoTheme,
): number {
  return (theme.semantic.stroke.emphasis * theme.semantic.stroke.scale) / 2;
}

/** Returns the settled top y-coordinate of the later record row. */
export function getSchemaEvolutionLaterRowY(input: Readonly<Input>): number {
  return ROW_START_Y + input.earlierRecords.length * ROW_PITCH;
}

/**
 * Translates a checked wrapped slot and its `availableBounds` to a frame-local
 * `(x, y)` origin for moving table headers and rows.
 */
export function translateSchemaEvolutionSlot(
  slot: CheckedWrappedTextSlotContext,
  x: number,
  y: number,
): CheckedWrappedTextSlotContext {
  const deltaX = x - slot.x;
  const deltaY = y - slot.y;
  return {
    ...slot,
    x,
    y,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + deltaX,
          y: slot.availableBounds.y + deltaY,
        }
      : undefined,
  };
}

function _getTempoDiagnostic(
  theme: ResolvedVideoTheme,
  neighbor: TextSlotIdentity,
  includeExpansionTempo: boolean,
  includeLaterTempo: boolean,
): SchemaEvolutionDiagnostic | undefined {
  if (!includeExpansionTempo && !includeLaterTempo) {
    return undefined;
  }
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const expansionOverruns =
    includeExpansionTempo &&
    EXPANSION_START_FRAME + scales.scale(EXPANSION_DURATION_FRAMES) >
      MISSING_REVEAL_START_FRAME;
  const laterEntryOverruns =
    includeLaterTempo &&
    LATER_ENTRY_START_FRAME + scales.scale(LATER_ENTRY_DURATION_FRAMES) >
      LATER_CAPTION_START_FRAME;
  if (!expansionOverruns && !laterEntryOverruns) {
    return undefined;
  }
  return {
    unsupportedGeometry: "scale-arrive",
    unsupportedGeometryField: "motion.tempo",
    unsupportedNeighbors: [neighbor],
  };
}

/**
 * Returns rough-box, rough-shape, motion-easing, and tempo diagnostics for one
 * `SchemaColumnEvolution` slot producer.
 */
export function getSchemaEvolutionSlotDiagnostic({
  theme,
  neighbor,
  includeBox = false,
  includeShape = false,
  includeTravel = false,
  includeReveal = false,
  includeExpansionTempo = false,
  includeLaterTempo = false,
}: Readonly<SlotDiagnosticOptions>): SchemaEvolutionDiagnostic | undefined {
  if (includeBox && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [neighbor],
    };
  }
  if (includeShape && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [neighbor],
    };
  }
  const kinds: Array<"travel" | "reveal"> = [
    ...(includeTravel ? (["travel"] as const) : []),
    ...(includeReveal ? (["reveal"] as const) : []),
  ];
  const easingDiagnostic = kinds.length
    ? getUncertifiedMotionEasingFromTheme({
        theme,
        kinds,
        neighbors: [neighbor],
      })
    : undefined;
  return (
    easingDiagnostic ??
    _getTempoDiagnostic(
      theme,
      neighbor,
      includeExpansionTempo,
      includeLaterTempo,
    )
  );
}
