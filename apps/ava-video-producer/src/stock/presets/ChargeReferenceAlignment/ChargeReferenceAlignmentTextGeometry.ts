import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { CONTEXT_FIELDS } from "./CONTEXT_FIELDS.constants";
import { getComparisonFromInput } from "./getComparisonFromInput";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ChargeReferenceAlignment.schema";

/** Stock preset identity for Charge Reference Alignment text slots. */
export const CHARGE_ALIGNMENT_ITEM = "charge-reference-alignment";

/** Half of the literal 1 px SVG stroke on context windows and rulers. */
export const CHARGE_UNIT_HALF_STROKE = 0.5;

/** Loop frames sampled for animated context registration and rulers. */
export const CHARGE_LOOP_FRAMES: readonly number[] = Array.from(
  { length: 180 },
  (_value, frame) => {
    return frame;
  },
);

/** Scaled chip corner radius derived from the resolved theme. */
export type ChargeThemeMetrics = {
  chipRadius: number;
};

/** Placement geometry for one billed or reference amount ruler. */
export type ChargeRulerPlacement = {
  x: number;
  y: number;
  width: number;
  labelX: number;
  labelY: number;
};

/** Row pose for one context field at one loop frame. */
export type ChargeContextRowPose = {
  index: number;
  field: (typeof CONTEXT_FIELDS)[number][0];
  copyKey: (typeof CONTEXT_FIELDS)[number][1];
  y: number;
  isMatched: boolean;
  referenceY: number;
};

/** Complete frame state for Charge Reference Alignment at one loop frame. */
export type ChargeFramePose = {
  frame: number;
  registration: number;
  rulerProgress: number;
  rows: readonly ChargeContextRowPose[];
};

type ChargeDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type ChargeSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

/** Returns scaled shape metrics derived from the resolved video theme. */
export function getChargeThemeMetrics(
  theme: ResolvedVideoTheme,
): ChargeThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    chipRadius: scales.corner(theme.semantic.corner.chip),
  };
}

/** Evaluates context registration progress at `frame` under `theme`. */
export function getChargeRegistrationProgress(
  theme: ResolvedVideoTheme,
  frame: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 12,
    authoredFrames: 58,
  });
}

/** Evaluates matched amount ruler progress at `frame` under `theme`. */
export function getChargeRulerProgress(
  theme: ResolvedVideoTheme,
  isMatched: boolean,
  frame: number,
): number {
  if (!isMatched) {
    return 0;
  }
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 71,
    authoredFrames: 54,
  });
}

/** Computes the vertical reference window anchor for one context row. */
export function getChargeReferenceY(
  index: number,
  isRowMatched: boolean,
  registration: number,
): number {
  const baseY = 130 + 42 * index;
  const targetOffset = isRowMatched ? 0 : 8;
  return baseY + 15 + (targetOffset - 15) * registration;
}

/** Computes ruler origin, bar width, and label coordinates for one ruler. */
export function getChargeRulerPlacement(
  isMatched: boolean,
  index: number,
): ChargeRulerPlacement {
  const x = isMatched ? 290 : 290 + index * 320;
  const y = isMatched ? 425 + index * 39 : 425;
  return {
    x,
    y,
    width: isMatched ? 600 : 260,
    labelX: isMatched ? 60 : x,
    labelY: isMatched ? y + 5 : y + 44,
  };
}

/** Formats a minor-unit total using the preset's currency precision. */
export function formatChargeAmount(
  total: number,
  minorUnitsPerUnit: 1 | 100,
): string {
  const precision = minorUnitsPerUnit === 100 ? 2 : 0;
  return (total / minorUnitsPerUnit).toFixed(precision);
}

/** Formats a signed eligible difference using the preset's precision. */
export function formatChargeDifference(
  difference: number,
  minorUnitsPerUnit: 1 | 100,
): string {
  const sign = difference > 0 ? "+" : "";
  return `${sign}${formatChargeAmount(difference, minorUnitsPerUnit)}`;
}

/** Samples context registration and ruler progress across all 180 frames. */
export function getChargeTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ChargeFramePose[] {
  const comparison = getComparisonFromInput(input);
  return CHARGE_LOOP_FRAMES.map((frame) => {
    const registration = getChargeRegistrationProgress(theme, frame);
    const rulerProgress = getChargeRulerProgress(
      theme,
      comparison.isMatched,
      frame,
    );
    const rows = CONTEXT_FIELDS.map(([field, copyKey], index) => {
      const isMatched = input.invoice[field] === input.reference[field];
      return {
        index,
        field,
        copyKey,
        y: 130 + 42 * index,
        isMatched,
        referenceY: getChargeReferenceY(index, isMatched, registration),
      };
    });
    return { frame, registration, rulerProgress, rows };
  });
}

/** Creates a non-text neighbor identity for charge alignment diagnostics. */
export function createChargeNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return { item: CHARGE_ALIGNMENT_ITEM, slotId, fieldPath: [], tokenPath };
}

/** Returns rough-profile or uncertified easing diagnostics for a slot. */
export function getChargeSlotDiagnostic(
  options: Readonly<ChargeDiagnosticOptions>,
): ChargeSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor } = options;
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
  if (!motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}
