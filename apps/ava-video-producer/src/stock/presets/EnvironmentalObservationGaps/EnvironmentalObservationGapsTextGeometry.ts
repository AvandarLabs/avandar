import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { makeObservationLayoutFromInput } from "./makeObservationLayoutFromInput";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./EnvironmentalObservationGaps.schema";

/** Stock preset identity for Environmental Observation Gaps text slots. */
export const OBSERVATION_GAPS_ITEM = "environmental-observation-gaps";

/** Half-width of unscaled 1 px SVG strokes in observation gaps. */
export const OBSERVATION_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths for Environmental Observation Gaps geometry. */
export type ObservationThemeMetrics = Readonly<{
  defaultHalf: number;
  hairlineHalf: number;
  personHalf: number;
  cloudStrokeHalf: number;
}>;

/** Field monitoring team pose sampled at one animation frame. */
export type ObservationTeamPose = Readonly<{
  visible: boolean;
  x: number;
  y: number;
  handX: number;
  reach: number;
}>;

/** Tile unfold, cloud lift, and team pose sampled at one animation frame. */
export type ObservationFramePose = Readonly<{
  frame: number;
  unfold: number;
  deltaY: number;
  lift: number;
  team: ObservationTeamPose | undefined;
}>;

/** Geometry diagnostic fields attached to an observation text slot. */
export type ObservationSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type GraphicRoleName = "body" | "label" | "data" | "secondary" | "value";

type ObservationDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  textEffectRole?: GraphicRoleName;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "reveal">;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});
const TEAM_PERSON_SCALE = 16 / 48;
const PERSON_BASE_STROKE = 2.5;
const CLOUD_WAVE_STROKE = 12;

type TeamPhaseProgress = Readonly<{
  returnProgress: number;
  vertical: number;
  approach: number;
  reach: number;
  visible: boolean;
}>;

function _getTeamPhaseProgress(
  theme: ResolvedVideoTheme,
  frame: number,
  start: number,
): TeamPhaseProgress {
  const press = theme.semantic.motion.press;
  const step = (offset: number) => {
    return getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: start + offset,
      authoredFrames: press,
    });
  };
  return {
    returnProgress: step(0),
    vertical: step(4),
    approach: step(8),
    reach: getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: start + 12,
      authoredFrames: 2,
    }),
    visible:
      getMotionEasingProgressFromTheme({
        theme,
        kind: "reveal",
        frame,
        startFrame: 54,
        authoredFrames: press,
      }) > 0,
  };
}

function _sampleTeamPose(
  checks: ReturnType<typeof makeObservationLayoutFromInput>["checks"],
  frame: number,
  theme: ResolvedVideoTheme,
): ObservationTeamPose | undefined {
  const index = Math.min(
    checks.length - 1,
    Math.max(0, Math.floor((frame - 56) / 18)),
  );
  const check = checks[index];
  if (!check) {
    return undefined;
  }
  const previous = checks[index - 1];
  const start = 56 + index * 18;
  const phase = _getTeamPhaseProgress(theme, frame, start);
  const departureX = previous ? previous.x - 20 : 235;
  const x =
    frame < start + 4
      ? departureX + (235 - departureX) * phase.returnProgress
      : 235 + (check.x - 20 - 235) * phase.approach;
  const startY = previous?.y ?? check.y;
  return {
    visible: phase.visible,
    x,
    y: startY + (check.y - startY) * phase.vertical,
    handX: x + 6 + 14 * phase.reach,
    reach: phase.reach,
  };
}

/** Returns scaled stroke half-widths from the active theme. */
export function getObservationThemeMetrics(
  theme: ResolvedVideoTheme,
): ObservationThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    hairlineHalf: scales.stroke(theme.semantic.stroke.hairline) / 2,
    personHalf: (scales.stroke(PERSON_BASE_STROKE) / 2) * TEAM_PERSON_SCALE,
    cloudStrokeHalf: scales.stroke(CLOUD_WAVE_STROKE) / 2,
  };
}

/** Creates a non-text neighbor identity for observation diagnostics. */
export function createObservationNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: OBSERVATION_GAPS_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns text-effect, rough-box, rough-shape, or motion diagnostics. */
export function getObservationSlotDiagnostic(
  options: Readonly<ObservationDiagnosticOptions>,
): ObservationSlotDiagnostic | undefined {
  const {
    theme,
    textEffectRole,
    boxNeighbor,
    shapeNeighbor,
    motionNeighbor,
    motionKinds = ["travel"],
  } = options;
  if (textEffectRole) {
    const role = theme.semantic.text.graphic[textEffectRole];
    if ((role.textShadow?.alpha ?? 0) > 0 || (role.glow?.opacity ?? 0) > 0) {
      return {
        unsupportedGeometry: "text-effect",
        unsupportedGeometryField: `text.graphic.${textEffectRole}`,
      };
    }
  }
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
  if (!motionNeighbor || motionKinds.length === 0) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Samples tile unfold, cloud lift, and team poses across 180 frames. */
export function getObservationTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ObservationFramePose[] {
  const { checks } = makeObservationLayoutFromInput(input);
  const hero = theme.semantic.motion.hero;
  return LOOP_FRAMES.map((frame) => {
    const unfold = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 16,
      authoredFrames: hero,
    });
    const lift = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 36,
      authoredFrames: 20,
    });
    return {
      frame,
      unfold,
      deltaY: 12 * (1 - unfold),
      lift,
      team: _sampleTeamPose(checks, frame, theme),
    };
  });
}
