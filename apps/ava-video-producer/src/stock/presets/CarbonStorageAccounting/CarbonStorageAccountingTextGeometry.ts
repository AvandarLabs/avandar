import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { OperatingEmissionRowShared } from "./OperatingEmissionRow/OperatingEmissionRowShared/OperatingEmissionRowShared";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockBoundsEdges } from "../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "./CarbonStorageAccounting.schema";

/** Stock preset identity for Carbon Storage Accounting text slots. */
export const CARBON_STORAGE_ITEM = "carbon-storage-accounting";

/** Canvas boundary edges shared by Carbon Storage slot clearers. */
export const CARBON_CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

/** 2D point in authored Carbon Storage SVG coordinates. */
export type CarbonPoint = Readonly<{ x: number; y: number }>;

/** Scaled stroke and ribbon half-widths derived from the input and theme. */
export type CarbonThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  heavyHalf: number;
  intakeHalf: number;
  personStrokeHalf: number;
  retainedHalf: number;
  releasedHalf: number;
  emissionHalves: readonly number[];
};

/** Operator cue, ribbon transfer, and net-reveal state at one loop frame. */
export type CarbonFramePose = {
  frame: number;
  cueProgress: number;
  transferProgress: number;
  showNetAccounting: boolean;
};

type CarbonDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type CarbonSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

const RIBBON_WIDTH = 24;
const PERSON_STROKE = 2.5;
const PERSON_SCALE = 42 / 48;

/** Returns scaled stroke and flow-ribbon half-widths from input and theme. */
export function getCarbonThemeMetrics(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): CarbonThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const { capturedTonnesCO2, releasedTonnesCO2 } = input.capture;
  const retained = capturedTonnesCO2 - releasedTonnesCO2;
  const retainedShare = retained / capturedTonnesCO2;
  const releasedShare = releasedTonnesCO2 / capturedTonnesCO2;
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    intakeHalf: scales.stroke(RIBBON_WIDTH) / 2,
    personStrokeHalf: (scales.stroke(PERSON_STROKE) / 2) * PERSON_SCALE,
    retainedHalf: scales.stroke(RIBBON_WIDTH * retainedShare) / 2,
    releasedHalf: scales.stroke(RIBBON_WIDTH * releasedShare) / 2,
    emissionHalves: input.operatingEmissions.map((row) => {
      return (
        scales.stroke(
          OperatingEmissionRowShared.RIBBON_WIDTH_PER_KILOTONNE *
            (row.tonnesCO2e / 1000),
        ) / 2
      );
    }),
  };
}

/** Creates a non-text neighbor identity for Carbon Storage diagnostics. */
export function createCarbonNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CARBON_STORAGE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified travel-easing diagnostics. */
export function getCarbonSlotDiagnostic(
  options: Readonly<CarbonDiagnosticOptions>,
): CarbonSlotDiagnostic | undefined {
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

/** Samples operator cue and transfer ribbon progress across 180 loop frames. */
export function getCarbonTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): CarbonFramePose[] {
  return LOOP_FRAMES.map((frame) => {
    return {
      frame,
      cueProgress: getMotionEasingProgressFromTheme({
        theme,
        kind: "travel",
        frame,
        startFrame: 44,
        authoredFrames: 10,
      }),
      transferProgress: getMotionEasingProgressFromTheme({
        theme,
        kind: "travel",
        frame,
        startFrame: 60,
        authoredFrames: 48,
      }),
      showNetAccounting: input.showNetAccounting && frame >= 108,
    };
  });
}

/** Returns the secondary text role stripped to native SVG text attributes. */
export function getCarbonNativeSecondaryRole(
  theme: ResolvedVideoTheme,
): ResolvedTypeStyle {
  return {
    ...theme.semantic.text.graphic.secondary,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}
