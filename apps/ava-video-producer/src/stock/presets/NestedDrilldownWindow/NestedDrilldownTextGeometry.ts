import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  CheckedWrappedTextSlotContext,
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./NestedDrilldownWindow.schema";

/** Stock preset identity for Nested Drilldown Window slots and neighbors. */
export const NESTED_DRILLDOWN_ITEM = "nested-drilldown-window";
/** Half of the default 1 px stroke on compartments, slips, and frames. */
export const BOX_HALF_STROKE = 0.5;
/** Authored corner radius on parent compartments before theme scaling. */
export const PARENT_GROUP_CORNER = 6;
/** Top y-coordinate of every parent compartment. */
export const PARENT_Y = 174;
/** Width of every parent and subgroup compartment. */
export const COMPARTMENT_WIDTH = 284;
/** Initial height of every parent compartment before shrinking. */
export const PARENT_START_HEIGHT = 390;
/** Settled height of every parent compartment in the context strip. */
export const PARENT_END_HEIGHT = 62;
/** Top y-coordinate of subgroup compartments and the detail window. */
export const WINDOW_Y = 294;
/** Left x-coordinate of the settled detail selection window. */
export const WINDOW_X = 36;
/** Width of the settled detail selection window. */
export const WINDOW_WIDTH = 888;
/** Height of subgroup compartments and the detail window. */
export const WINDOW_HEIGHT = 266;
/** Width of every record slip at setup and subgroup stages. */
export const RECORD_START_WIDTH = 276;
/** Height of every record slip at setup and subgroup stages. */
export const RECORD_START_HEIGHT = 40;
/** Height of every settled detail record slip. */
export const RECORD_DETAIL_HEIGHT = 50;
/** Final shrinking height of receding non-detail record slips. */
export const RECORD_FADED_HEIGHT = 20;
/** Left cap horizontal projection of a 45-degree 1 px breadcrumb chevron. */
export const CHEVRON_LEFT_CAP = 0.5 / Math.SQRT2;
/** Right miter tip projection of a 90-degree 1 px breadcrumb chevron. */
export const CHEVRON_RIGHT_MITER = 0.5 * Math.SQRT2;
/** Top outer y-coordinate of every breadcrumb chevron. */
export const CHEVRON_TOP_Y = 106 - CHEVRON_LEFT_CAP;
/** Bottom outer y-coordinate of every breadcrumb chevron. */
export const CHEVRON_BOTTOM_Y = 118 + CHEVRON_LEFT_CAP;
/** Authored inset-frame stroke width before theme stroke scaling. */
const INSET_SELECTION_STROKE = 5;

/** Unsupported geometry diagnostic fields shared across drilldown slots. */
export type NestedDrilldownDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type SlotDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  includeReveal?: boolean;
};

/** Returns distinct first-dimension parent groups in authored order. */
export function getDrillParentGroups(input: Readonly<Input>): string[] {
  return [
    ...new Set(
      input.records.map((record) => {
        return record.groups[0];
      }),
    ),
  ];
}

/** Returns distinct second-dimension subgroups within the selected parent. */
export function getDrillSubgroups(input: Readonly<Input>): string[] {
  return [
    ...new Set(
      input.records
        .filter((record) => {
          return record.groups[0] === input.selectionPath[0];
        })
        .map((record) => {
          return record.groups[1];
        }),
    ),
  ];
}

/** Returns the maximum half-stroke of the active selection window frame. */
export function getDrillSelectionHalfStroke(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): number {
  const baseStroke =
    input.selectionStyle === "inset-frame"
      ? INSET_SELECTION_STROKE
      : theme.semantic.stroke.default;
  return Math.max(
    BOX_HALF_STROKE,
    (baseStroke * theme.semantic.stroke.scale) / 2,
  );
}

/** Creates a canonical non-text neighbor identity for drilldown diagnostics. */
export function createDrillNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: NESTED_DRILLDOWN_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/**
 * Returns rough-box, rough-shape, and reveal-easing diagnostics for one
 * `NestedDrilldownWindow` slot producer.
 */
export function getDrillSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionNeighbor,
  includeReveal = false,
}: Readonly<SlotDiagnosticOptions>): NestedDrilldownDiagnostic | undefined {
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
  const targetNeighbor = motionNeighbor ?? shapeNeighbor ?? boxNeighbor;
  if (!includeReveal || !targetNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["reveal"],
    neighbors: [targetNeighbor],
  });
}

function _isClassicDrillSlot(slot: Readonly<TextSlot>): boolean {
  const style = getTextStyleFromTypeStyle({
    role: slot.role,
    sizePx: slot.fontSize,
    defaultLineHeight: 1.3,
  });
  return style.ok && style.value.profile === "classic";
}

/**
 * Updates the active text of the checked context heading while retaining its
 * frame-invariant `envelopeTexts` witness set.
 */
export function withDrillHeadingText(
  slot: CheckedWrappedTextSlotContext,
  text: string,
): CheckedWrappedTextSlotContext {
  return { ...slot, text };
}

/**
 * Translates a checked wrapped drilldown record slot and its local bounds to
 * the current frame-local slip pose while preserving Classic dynamic width.
 */
export function translateWrappedDrillSlot(
  slot: CheckedWrappedTextSlotContext,
  x: number,
  y: number,
  classicWidth: number,
): CheckedWrappedTextSlotContext {
  const dx = x - slot.x;
  const dy = y - slot.y;
  const width = _isClassicDrillSlot(slot) ? classicWidth : slot.width;
  return {
    ...slot,
    x,
    y,
    width,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + dx,
          y: slot.availableBounds.y + dy,
        }
      : undefined,
  };
}
