import { prop, propEq } from "@avandar/utils";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getPickedValueFromInput } from "./getPickedValueFromInput";
import { controls } from "./GroupedValuePicker.controls";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  CheckedWrappedTextSlotContext,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./GroupedValuePicker.schema";

/** Stock preset identity for Grouped Value Picker slots and neighbors. */
export const GROUPED_VALUE_PICKER_ITEM = "grouped-value-picker";
/** Half of the default 1 px stroke on cards, bays, and copy chips. */
export const BOX_HALF_STROKE = 0.5;
/** Authored corner radius on the derived result card before theme scaling. */
export const RESULT_CARD_CORNER = 6;
/** Authored corner radius on moving value copy chips before theme scaling. */
export const COPY_CHIP_CORNER = 3;
/** Top y-coordinate of every source observation tile. */
export const TILE_Y = 160;
/** Width of every source observation tile. */
export const TILE_WIDTH = 144;
/** Height of every source observation tile. */
export const TILE_HEIGHT = 132;
/** Left x-coordinate of the settled derived result card. */
export const RESULT_CARD_X = 645;
/** Top y-coordinate of the settled derived result card. */
export const RESULT_CARD_Y = 340;
/** Width of the derived result card. */
export const RESULT_CARD_WIDTH = 267;
/** Height of the derived result card. */
export const RESULT_CARD_HEIGHT = 195;
/** Width of each mode frequency bay. */
export const MODE_BAY_WIDTH = 174;
/** Vertical cap projection of the 1 px flow-arrow head segment `(7, 5)`. */
const FLOW_ARROW_CAP_Y = (0.5 * 7) / Math.hypot(7, 5);
/** Bottom outer y-coordinate of the observation flow arrows. */
export const FLOW_ARROW_BOTTOM_Y = 320 + FLOW_ARROW_CAP_Y;

const GRAPHEMES: Intl.Segmenter = new Intl.Segmenter("und", {
  granularity: "grapheme",
});

/** Unsupported geometry diagnostic fields shared across picker slots. */
export type GroupedValuePickerDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

/** Derived display text and unit for the picker result card. */
export type PickerResultDisplay = {
  value: number | null;
  result: string;
  unit: string;
};

type SlotDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  includeTravel?: boolean;
};

/** Returns the authored select-option label for a picker rule or policy. */
export function getPickerSelectLabel(
  path: "rule" | "nullPolicy",
  value: string,
): string {
  const control = controls.find(propEq("path", path));
  if (control?.kind !== "select" || !("options" in control)) {
    throw new Error("Picker select control is missing.");
  }
  const option = control.options.find(propEq("value", value));
  if (!option) {
    throw new Error("Picker select option is missing.");
  }
  return option.label.message;
}

/** Splits a literal observation ID into 6-grapheme display lines. */
export function getPickerIdentityLines(id: string): string[] {
  return Array.from(GRAPHEMES.segment(id), prop("segment")).reduce<string[]>(
    (lines, segment, graphemeIndex) => {
      const lineIndex = Math.floor(graphemeIndex / 6);
      const next = [...lines];
      next[lineIndex] = `${next[lineIndex] ?? ""}${segment}`;
      return next;
    },
    [],
  );
}

/** Computes the derived numeric result, formatted text, and active unit. */
export function getPickerResultDisplay(
  input: Readonly<Input>,
): PickerResultDisplay {
  const value = getPickedValueFromInput(input);
  const rounded =
    value === null
      ? null
      : input.rule === "mean"
        ? Number(value.toFixed(2))
        : value;
  const result =
    value === null
      ? input.labels.missing
      : rounded !== value
        ? `≈ ${rounded}`
        : String(value);
  const unit =
    input.rule === "count" ? input.labels.countUnit : input.labels.unit;
  return { value, result, unit };
}

/** Builds the calculation formula string for every non-mode picker rule. */
export function getPickerFormulaText(input: Readonly<Input>): string {
  const numeric = input.observations.flatMap(({ value }) => {
    return value === null ? [] : [value];
  });
  if (input.rule === "mean") {
    return `(${numeric.join(" + ")}) ÷ ${numeric.length}`;
  }
  if (input.rule === "count") {
    return numeric
      .map(() => {
        return "1";
      })
      .join(" + ");
  }
  if (input.rule === "sum") {
    return numeric.join(" + ");
  }
  if (input.rule === "first") {
    return "①";
  }
  return `${input.rule}(${numeric.join(", ")})`;
}

/** Returns the maximum half-stroke painted on observation tile `index`. */
export function getPickerTileHalfStroke(
  input: Readonly<Input>,
  index: number,
  theme: ResolvedVideoTheme,
): number {
  const { stroke } = theme.semantic;
  const hairline = stroke.hairline * stroke.scale;
  const emphasis = stroke.emphasis * stroke.scale;
  const width =
    input.rule === "first" && index === 0
      ? Math.max(hairline, emphasis)
      : hairline;
  return width / 2;
}

/** Creates a canonical non-text neighbor identity for picker diagnostics. */
export function createPickerNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: GROUPED_VALUE_PICKER_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/**
 * Returns rough-box, rough-shape, and travel-easing diagnostics for one
 * `GroupedValuePicker` slot producer.
 */
export function getPickerSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionNeighbor,
  includeTravel = false,
}: Readonly<SlotDiagnosticOptions>): GroupedValuePickerDiagnostic | undefined {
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
 * Translates a checked wrapped picker slot and its local bounds to the current
 * frame-local value copy pose.
 */
export function translateWrappedPickerSlot(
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
