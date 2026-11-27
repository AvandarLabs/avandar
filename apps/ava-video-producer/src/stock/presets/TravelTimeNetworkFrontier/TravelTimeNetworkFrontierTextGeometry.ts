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

/** Motion easing kinds animating Travel Time Network Frontier geometry. */
export type TravelFrontierMotionKind = "reveal" | "travel";

/** Graphic text roles that paint SVG filters in network frontier scenes. */
export type TravelFrontierTextEffectField =
  | "text.graphic.data"
  | "text.graphic.value";

/** Scaled stroke half-widths for Travel Time Network Frontier shapes. */
export type TravelFrontierThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  reachedHalf: number;
};

/** Frontier travel progress, marker fills, and road opacities at one frame. */
export type TravelFrontierFramePose = {
  frame: number;
  travelProgress: number;
  time: number;
  markerActive: readonly number[];
  roadOpacity: readonly number[];
};

/** Geometry diagnostic fields attached to a network frontier text slot. */
export type TravelFrontierSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type TravelFrontierDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: readonly TravelFrontierMotionKind[];
  motionNeighbor?: TextSlotIdentity;
  textEffectRole?: Readonly<ResolvedTypeStyle>;
  textEffectField?: TravelFrontierTextEffectField;
};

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

/** Returns text-effect, rough-shape, or uncertified motion diagnostics. */
export function getTravelFrontierSlotDiagnostic(
  options: Readonly<TravelFrontierDiagnosticOptions>,
): TravelFrontierSlotDiagnostic | undefined {
  const {
    theme,
    shapeNeighbor,
    motionKinds,
    motionNeighbor,
    textEffectRole,
    textEffectField,
  } = options;
  if (
    textEffectRole &&
    textEffectField &&
    ((textEffectRole.textShadow && textEffectRole.textShadow.alpha > 0) ||
      (textEffectRole.glow && textEffectRole.glow.opacity > 0))
  ) {
    return {
      unsupportedGeometry: "text-effect",
      unsupportedGeometryField: textEffectField,
    };
  }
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

function _sampleFrontierPose(
  input: Readonly<Input>,
  nodes: ReturnType<typeof getTravelCostsFromInput>,
  theme: ResolvedVideoTheme,
  frame: number,
  listStagger: number,
): TravelFrontierFramePose {
  const { motion } = theme.semantic;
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
    return getMotionEasingProgressFromTheme({
      theme,
      kind: "entrance",
      frame,
      startFrame:
        node.cost === 0 ? 0 : 46 + (58 * node.cost) / input.budgetMinutes,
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
    travelProgress,
    time: input.budgetMinutes * travelProgress,
    markerActive,
    roadOpacity,
  };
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
    return _sampleFrontierPose(input, nodes, theme, frame, listStagger);
  });
}
