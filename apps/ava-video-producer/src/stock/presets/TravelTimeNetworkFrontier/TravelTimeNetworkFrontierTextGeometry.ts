import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getTravelCostsFromInput } from "./getTravelCostsFromInput";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./TravelTimeNetworkFrontier.schema";

/** Stock preset identity for Travel Time Network Frontier text slots. */
export const TRAVEL_FRONTIER_ITEM = "travel-time-network-frontier";

/** Scaled stroke half-widths for Travel Time Network Frontier shapes. */
export type TravelFrontierThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  reachedHalf: number;
};

type TravelFrontierFramePose = {
  frame: number;
  time: number;
  markerActive: readonly number[];
  roadOpacity: readonly number[];
};

type TravelFrontierDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"entrance" | "reveal" | "travel">;
  motionNeighbor?: TextSlotIdentity;
};

type TravelFrontierSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Returns scaled stroke half-widths for markers and road strokes. */
export function getTravelFrontierThemeMetrics(
  theme: ResolvedVideoTheme,
): TravelFrontierThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    reachedHalf: scales.stroke(5) / 2,
  };
}

/**
 * Returns the native SVG attribute view of `text.graphic.secondary` matching
 * `CostLabel`'s classic `<text>` attributes.
 */
export function getTravelFrontierNativeSecondaryRole(
  theme: ResolvedVideoTheme,
): ResolvedTypeStyle {
  const secondary = theme.semantic.text.graphic.secondary;
  return {
    ...secondary,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

/** Creates a non-text neighbor identity for network frontier diagnostics. */
export function createTravelFrontierNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: TRAVEL_FRONTIER_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-shape or uncertified motion easing diagnostics. */
export function getTravelFrontierSlotDiagnostic(
  options: Readonly<TravelFrontierDiagnosticOptions>,
): TravelFrontierSlotDiagnostic | undefined {
  const { theme, shapeNeighbor, motionKinds, motionNeighbor } = options;
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  if (!motionKinds?.length || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Samples frontier time, markers, and road reveals across 180 frames. */
export function getTravelFrontierTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TravelFrontierFramePose[] {
  const { motion } = theme.semantic;
  const { scaleStagger } = createVideoMotionScalesFromTokens(motion);
  const listStagger = scaleStagger(motion.stagger.list);
  const nodes = getTravelCostsFromInput(input);
  return LOOP_FRAMES.map((frame) => {
    const travelProgress = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 46,
      authoredFrames: 64,
    });
    const markerActive = nodes.map((node) => {
      if (node.cost > input.budgetMinutes) {
        return 0;
      }
      const startFrame =
        node.cost === 0 ? 0 : 46 + (58 * node.cost) / input.budgetMinutes;
      return getMotionEasingProgressFromTheme({
        theme,
        kind: "entrance",
        frame,
        startFrame,
        authoredFrames: motion.chip,
      });
    });
    const roadOpacity = input.roads.map((_road, index) => {
      return getMotionEasingProgressFromTheme({
        theme,
        kind: "reveal",
        frame,
        startFrame: 13 + index * listStagger,
        authoredFrames: motion.hero,
      });
    });
    return {
      frame,
      time: input.budgetMinutes * travelProgress,
      markerActive,
      roadOpacity,
    };
  });
}
