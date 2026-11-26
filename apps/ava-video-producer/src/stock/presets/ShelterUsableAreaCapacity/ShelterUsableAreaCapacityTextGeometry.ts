import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ShelterUsableAreaCapacity.schema";

/** Stock preset identity for Shelter Usable Area Capacity text slots. */
export const SHELTER_CAPACITY_ITEM = "shelter-usable-area-capacity";

/** Half-width of unscaled 1 px SVG strokes in Shelter Usable Area Capacity. */
export const SHELTER_UNIT_HALF_STROKE = 0.5;

/** Motion easing kinds animating Shelter Usable Area Capacity geometry. */
export type ShelterMotionKind = "entrance" | "reveal";

/** Scaled stroke half-widths from the active video theme. */
export type ShelterThemeMetrics = {
  defaultHalf: number;
  divisionHalf: number;
};

/** One floor tile's animated geometry at a single integer frame. */
export type ShelterTilePose = {
  isSleeping: boolean;
  lift: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Tile geometries and reveal progress sampled at one loop frame. */
export type ShelterFramePose = {
  frame: number;
  lift: number;
  unroll: number;
  reveal: number;
  tiles: readonly ShelterTilePose[];
};

/** Geometry diagnostic fields attached to a wrapped shelter text slot. */
export type ShelterSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type ShelterDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: readonly ShelterMotionKind[];
  motionNeighbor?: TextSlotIdentity;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, from: number, to: number): number {
  return from + (to - from) * progress;
}

function _sampleTilePose(
  input: Readonly<Input>,
  tile: Readonly<Input["floorTiles"][number]>,
  sleepingRanks: ReadonlyMap<string, number>,
  lift: number,
  unroll: number,
): ShelterTilePose {
  const isSleeping = tile.role === "sleeping";
  const rank = sleepingRanks.get(tile.id) ?? -1;
  return {
    isSleeping,
    lift: isSleeping ? 0 : lift,
    x: isSleeping
      ? _mix(
          unroll,
          60 + tile.column * 82,
          60 + (rank * 360) / input.floorTiles.length,
        )
      : 60 + tile.column * 82,
    y: isSleeping
      ? _mix(unroll, 145 + tile.row * 62, 390)
      : 145 + tile.row * 62 - lift,
    width: isSleeping ? _mix(unroll, 82, 360 / input.floorTiles.length) : 82,
    height: isSleeping ? _mix(unroll, 62, 24) : 62,
  };
}

/** Returns scaled stroke half-widths for Shelter Usable Area Capacity. */
export function getShelterThemeMetrics(
  theme: ResolvedVideoTheme,
): ShelterThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    divisionHalf: scales.stroke(0.8) / 2,
  };
}

/** Creates a non-text neighbor identity for shelter geometry diagnostics. */
export function createShelterNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return { item: SHELTER_CAPACITY_ITEM, slotId, fieldPath: [], tokenPath };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getShelterSlotDiagnostic(
  options: Readonly<ShelterDiagnosticOptions>,
): ShelterSlotDiagnostic | undefined {
  const {
    theme,
    boxNeighbor,
    shapeNeighbor,
    motionKinds = [],
    motionNeighbor,
  } = options;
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
  if (motionKinds.length === 0 || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

function _sampleFramePose(
  frame: number,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  sleepingRanks: ReadonlyMap<string, number>,
  revealDuration: number,
): ShelterFramePose {
  const lift =
    24 *
    getMotionEasingProgressFromTheme({
      theme,
      kind: "entrance",
      frame,
      startFrame: 36,
      authoredFrames: 36,
    });
  const unroll = getMotionEasingProgressFromTheme({
    theme,
    kind: "entrance",
    frame,
    startFrame: 72,
    authoredFrames: 36,
  });
  const reveal = getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame: 108,
    authoredFrames: revealDuration,
  });
  return {
    frame,
    lift,
    unroll,
    reveal,
    tiles: input.floorTiles.map((tile) => {
      return _sampleTilePose(input, tile, sleepingRanks, lift, unroll);
    }),
  };
}

/** Samples tile lifts, sleeping unroll, and reveal across 180 frames. */
export function getShelterTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ShelterFramePose[] {
  const revealDuration =
    theme.semantic.motion.reveal.duration ?? theme.semantic.motion.panel;
  const sleepingRanks = new Map(
    input.floorTiles
      .filter((tile) => {
        return tile.role === "sleeping";
      })
      .map((tile, rank) => {
        return [tile.id, rank];
      }),
  );
  return LOOP_FRAMES.map((frame) => {
    return _sampleFramePose(frame, input, theme, sleepingRanks, revealDuration);
  });
}
