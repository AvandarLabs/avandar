import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { PlanarPolygon } from "../../geography/PlanarPolygon/PlanarPolygon";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./GisLayerIntersectionTally.schema";

/** Stock preset identity for GIS Layer Intersection Tally text slots. */
export const GIS_TALLY_ITEM = "gis-layer-intersection-tally";

/** Half of the literal 1 px SVG stroke on household anchor leaders. */
export const GIS_LEADER_HALF_STROKE = 0.5;

/** Radius of each household badge circle in viewBox pixels. */
export const GIS_BADGE_RADIUS = 11;

/** Loop frames sampled for GIS layer registration and badge lifts. */
export const GIS_LOOP_FRAMES: readonly number[] = Array.from(
  { length: 180 },
  (_value, frame) => {
    return frame;
  },
);

/** Scaled stroke half-widths derived from the resolved theme. */
export type GisThemeMetrics = {
  defaultHalf: number;
  outlineHalf: number;
  heavyHalf: number;
};

/** 2D point in GIS viewBox coordinates. */
export type GisPoint = {
  x: number;
  y: number;
};

/** Selection flags and tallied quantities for one GIS input. */
export type GisTallyQuantities = {
  selected: readonly boolean[];
  selectedQuantity: number;
  totalQuantity: number;
};

/** Household anchor and badge pose at one loop frame. */
export type GisBadgePose = {
  index: number;
  isSelected: boolean;
  mapX: number;
  mapY: number;
  x: number;
  y: number;
};

/** Complete GIS animation state at one loop frame. */
export type GisFramePose = {
  frame: number;
  registration: number;
  reveal: number;
  badges: readonly GisBadgePose[];
};

type GisDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "reveal">;
  motionNeighbor?: TextSlotIdentity;
};

type GisSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

/** Returns scaled stroke half-widths derived from the resolved theme. */
export function getGisThemeMetrics(theme: ResolvedVideoTheme): GisThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    outlineHalf: scales.stroke(theme.semantic.stroke.outline) / 2,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
  };
}

/** Projects a normalized `[0..100]` map point into authored SVG coordinates. */
export function getGisMapPoint(x: number, y: number): GisPoint {
  return { x: 110 + x * 3.8, y: 180 + y * 2.7 };
}

/** Evaluates whether one household satisfies the active set operation. */
export function isGisHouseholdSelected(
  input: Readonly<Input>,
  household: Readonly<Input["households"][number]>,
): boolean {
  const point: [number, number] = [household.x, household.y];
  const first =
    PlanarPolygon.getPointClassification({
      point,
      polygon: input.layers[0].polygon,
    }) === "inside";
  const second =
    PlanarPolygon.getPointClassification({
      point,
      polygon: input.layers[1].polygon,
    }) === "inside";
  return first && (input.operation === "intersection" ? second : !second);
}

/** Computes household selection flags and tallied numerator/denominator. */
export function getGisTallyQuantities(
  input: Readonly<Input>,
): GisTallyQuantities {
  const selected = input.households.map((household) => {
    return isGisHouseholdSelected(input, household);
  });
  const measureOf = (household: Input["households"][number]): number => {
    return input.measure === "members" ? household.members : 1;
  };
  const totalQuantity = input.households.reduce((sum, household) => {
    return sum + measureOf(household);
  }, 0);
  const selectedQuantity = input.households.reduce((sum, household, index) => {
    return sum + (selected[index] ? measureOf(household) : 0);
  }, 0);
  return { selected, selectedQuantity, totalQuantity };
}

/** Evaluates map sheet registration progress at `frame` under `theme`. */
export function getGisRegistrationProgress(
  theme: ResolvedVideoTheme,
  frame: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 36,
    authoredFrames: 36,
  });
}

/** Evaluates result geometry reveal opacity at `frame` under `theme`. */
export function getGisResultRevealProgress(
  theme: ResolvedVideoTheme,
  frame: number,
): number {
  const authoredFrames =
    theme.semantic.motion.reveal.duration ?? theme.semantic.motion.panel;
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame: 72,
    authoredFrames,
  });
}

/** Evaluates selected household badge lift progress at `frame`. */
export function getGisBadgeProgress(
  theme: ResolvedVideoTheme,
  isSelected: boolean,
  frame: number,
): number {
  if (!isSelected) {
    return 0;
  }
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 84,
    authoredFrames: 24,
  });
}

/** Computes badge center coordinates for household `index` at `progress`. */
export function getGisBadgeCenter(
  index: number,
  isSelected: boolean,
  progress: number,
): GisPoint {
  const startX = 125 + (index % 4) * 112;
  const startY = 205 + Math.floor(index / 4) * 105;
  if (!isSelected) {
    return { x: startX, y: startY };
  }
  return {
    x: startX + (580 - startX) * progress,
    y: startY + (174 + index * 28 - startY) * progress,
  };
}

/** Samples registration, result reveal, and badge lifts across 180 frames. */
export function getGisTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): GisFramePose[] {
  const { selected } = getGisTallyQuantities(input);
  return GIS_LOOP_FRAMES.map((frame) => {
    const registration = getGisRegistrationProgress(theme, frame);
    const reveal = getGisResultRevealProgress(theme, frame);
    const badges = input.households.map((household, index) => {
      const isSelected = selected[index];
      const progress = getGisBadgeProgress(theme, isSelected, frame);
      const mapPoint = getGisMapPoint(household.x, household.y);
      const center = getGisBadgeCenter(index, isSelected, progress);
      return {
        index,
        isSelected,
        mapX: mapPoint.x,
        mapY: mapPoint.y,
        x: center.x,
        y: center.y,
      };
    });
    return { frame, registration, reveal, badges };
  });
}

/** Creates a non-text neighbor identity for GIS text slot diagnostics. */
export function createGisNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return { item: GIS_TALLY_ITEM, slotId, fieldPath: [], tokenPath };
}

/** Returns rough-shape or uncertified motion easing diagnostics for a slot. */
export function getGisSlotDiagnostic(
  options: Readonly<GisDiagnosticOptions>,
): GisSlotDiagnostic | undefined {
  const { theme, shapeNeighbor, motionKinds, motionNeighbor } = options;
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  if (!motionKinds || motionKinds.length === 0 || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}
