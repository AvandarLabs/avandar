import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./StormwaterStorageSpill.schema";
import type { WaterDestination } from "./waterDestinationKeys";

/** Stock preset identity for Stormwater Storage Spill text slots. */
export const STORMWATER_STORAGE_SPILL_ITEM = "stormwater-storage-spill";

/** Motion easing kinds animating Stormwater Storage Spill geometry. */
export type StormwaterMotionKind = "reveal" | "travel";

/** Conserved event volumes and spill geometry for Stormwater Storage Spill. */
export type StormwaterVolumes = {
  incoming: number;
  infiltration: number;
  discharge: number;
  detained: number;
  overflow: number;
  lip: number;
  crest: number;
  outside: number;
};

/** Scaled stroke half-widths for Stormwater Storage Spill geometry. */
export type StormwaterThemeMetrics = {
  emphasisHalf: number;
  heavyHalf: number;
  inflowHalf: number;
  personHalf: number;
  unitHalf: number;
};

/** Per-frame visibility and animated poses for Stormwater Storage Spill. */
export type StormwaterFramePose = {
  frame: number;
  inflowVisible: boolean;
  handleProgress: number;
  handleY: number;
  detentionHeight: number;
  outletProgress: number;
  spillProgress: number;
  balanceVisible: boolean;
};

/** Geometry diagnostic fields attached to a wrapped stormwater text slot. */
export type StormwaterSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type StormwaterDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: readonly StormwaterMotionKind[];
  motionNeighbor?: TextSlotIdentity;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

const INFLOW_STROKE = 8;
const PERSON_STROKE = 2.5;
const PERSON_SCALE = 42 / 48;
const UNIT_HALF_STROKE = 0.5;
const HANDLE_REVEAL_FRAME = 36;
const INFLOW_HIDE_FRAME = 96;
const BALANCE_REVEAL_FRAME = 108;
const OUTLET_START_FRAME = 48;
const OUTLET_DURATION_FRAMES = 36;
const SPILL_START_FRAME = 84;
const SPILL_DURATION_FRAMES = 24;

/** Returns the left-to-right caption destination order for `overflowSide`. */
export function getStormwaterDestinationOrder(
  overflowSide: Input["overflowSide"],
): readonly WaterDestination[] {
  return overflowSide === "left"
    ? ["overflow", "infiltration", "detained", "discharge"]
    : ["infiltration", "detained", "discharge", "overflow"];
}

/** Computes exact conserved volumes and spill coordinates from input. */
export function getStormwaterVolumes(
  input: Readonly<Input>,
): StormwaterVolumes {
  const { incomingM3, infiltratedM3, dischargedM3 } = input.event;
  const remainder = incomingM3 - (infiltratedM3 + dischargedM3);
  const detained = Math.min(input.detentionCapacityM3, remainder);
  const overflow = remainder - detained;
  const lip = 380 - Math.min(input.detentionCapacityM3 / incomingM3, 1) * 140;
  return {
    incoming: incomingM3,
    infiltration: infiltratedM3,
    discharge: dischargedM3,
    detained,
    overflow,
    lip,
    crest: input.overflowSide === "left" ? 340 : 620,
    outside: input.overflowSide === "left" ? 80 : 880,
  };
}

/** Returns scaled stroke half-widths for Stormwater Storage Spill shapes. */
export function getStormwaterThemeMetrics(
  theme: ResolvedVideoTheme,
): StormwaterThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    inflowHalf: scales.stroke(INFLOW_STROKE) / 2,
    personHalf: (scales.stroke(PERSON_STROKE) * PERSON_SCALE) / 2,
    unitHalf: UNIT_HALF_STROKE,
  };
}

/** Creates a non-text neighbor identity for stormwater diagnostics. */
export function createStormwaterNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: STORMWATER_STORAGE_SPILL_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns differential rough-shape or reveal/travel easing diagnostics. */
export function getStormwaterSlotDiagnostic(
  options: Readonly<StormwaterDiagnosticOptions>,
): StormwaterSlotDiagnostic | undefined {
  const { theme, shapeNeighbor, motionKinds = [], motionNeighbor } = options;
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

function _sampleProgress(
  theme: ResolvedVideoTheme,
  kind: StormwaterMotionKind,
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind,
    frame,
    startFrame,
    authoredFrames,
  });
}

function _sampleStormwaterPose(
  frame: number,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  volumes: Readonly<StormwaterVolumes>,
  revealAuthored: number,
): StormwaterFramePose {
  const sample = (
    kind: StormwaterMotionKind,
    startFrame: number,
    authoredFrames: number,
  ) => {
    return _sampleProgress(theme, kind, frame, startFrame, authoredFrames);
  };
  const revealedHandleProgress = sample(
    "reveal",
    HANDLE_REVEAL_FRAME,
    revealAuthored,
  );
  const inflowHide = sample("reveal", INFLOW_HIDE_FRAME, revealAuthored);
  const outletProgress = sample(
    "travel",
    OUTLET_START_FRAME,
    OUTLET_DURATION_FRAMES,
  );
  const spillProgress = sample(
    "travel",
    SPILL_START_FRAME,
    SPILL_DURATION_FRAMES,
  );
  const balanceOpacity = sample("reveal", BALANCE_REVEAL_FRAME, revealAuthored);
  return {
    frame,
    inflowVisible: 1 - inflowHide > 0,
    handleProgress: revealedHandleProgress,
    handleY: 210 + (185 - 210) * revealedHandleProgress,
    detentionHeight:
      (volumes.detained / volumes.incoming) * 140 * outletProgress,
    outletProgress,
    spillProgress,
    balanceVisible: input.showBalance && balanceOpacity > 0,
  };
}

/** Samples visibility, handle motion, and flow progress across 180 frames. */
export function getStormwaterTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StormwaterFramePose[] {
  const { motion } = theme.semantic;
  const revealAuthored = motion.reveal.duration ?? motion.panel;
  const volumes = getStormwaterVolumes(input);
  return LOOP_FRAMES.map((frame) => {
    return _sampleStormwaterPose(frame, input, theme, volumes, revealAuthored);
  });
}
