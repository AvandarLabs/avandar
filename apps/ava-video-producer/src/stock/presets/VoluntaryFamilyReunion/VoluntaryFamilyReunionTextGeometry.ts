import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./VoluntaryFamilyReunion.schema";

/** Stock preset identity for Voluntary Family Reunion text slots. */
export const VOLUNTARY_REUNION_ITEM = "voluntary-family-reunion";

/** Half-width of unscaled 1 px SVG strokes in Voluntary Family Reunion. */
export const REUNION_UNIT_HALF_STROKE = 0.5;

/** Motion easing kinds animating Voluntary Family Reunion geometry. */
export type ReunionMotionKind = "travel";

/** Scaled stroke half-widths and card corner radius for reunion scenes. */
export type ReunionThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  cardRadius: number;
};

/** One member's live horizontal position, stride, and hand pose at a frame. */
export type ReunionMemberPose = {
  groupIndex: number;
  memberIndex: number;
  globalIndex: number;
  x: number;
  finalX: number;
  y: number;
  stride: number;
  greeting: number;
  accepting: boolean;
  acceptProgress: number;
  handX: number;
  handY: number;
};

/** Invitation acceptance flags and member poses at one authored frame. */
export type ReunionFramePose = {
  frame: number;
  travel: number;
  greeting: number;
  accepted: readonly [boolean, boolean];
  members: readonly ReunionMemberPose[];
};

/** Geometry diagnostic fields attached to a reunion text slot. */
export type ReunionSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type ReunionDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: readonly ReunionMotionKind[];
  motionNeighbor?: TextSlotIdentity;
};

type MemberSampleContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  frame: number;
  travel: number;
  greeting: number;
  numMembers: number;
  stagger18: number;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getMemberHandPosition(
  context: Readonly<MemberSampleContext>,
  groupIndex: number,
  x: number,
  y: number,
  accepting: boolean,
  acceptProgress: number,
): { handX: number; handY: number } {
  const side = groupIndex === 0 ? 1 : -1;
  if (accepting) {
    return {
      handX:
        x + 18 + ((groupIndex === 0 ? 246 : 866) - (x + 18)) * acceptProgress,
      handY: y - 28 + (282 - (y - 28)) * acceptProgress,
    };
  }
  const isWave = context.input.greeting === "wave";
  return {
    handX: x + side * (isWave ? 22 : 34) * context.greeting,
    handY: y - 28 - (isWave ? 36 : 8) * context.greeting,
  };
}

function _getMemberAcceptState(
  context: Readonly<MemberSampleContext>,
  groupIndex: number,
  memberIndex: number,
): { accepting: boolean; acceptProgress: number } {
  const acceptStart = 28 + groupIndex * context.stagger18;
  const accepting =
    memberIndex === 0 &&
    context.frame >= acceptStart &&
    context.frame <= 40 + groupIndex * context.stagger18;
  const acceptProgress = getMotionEasingProgressFromTheme({
    theme: context.theme,
    kind: "travel",
    frame: context.frame,
    startFrame: acceptStart,
    authoredFrames: context.theme.semantic.motion.whip,
  });
  return { accepting, acceptProgress };
}

function _sampleMemberPose(
  context: Readonly<MemberSampleContext>,
  groupIndex: number,
  memberIndex: number,
  globalIndex: number,
): ReunionMemberPose {
  const { frame, travel, greeting, numMembers } = context;
  const startX = (groupIndex === 0 ? 100 : 680) + memberIndex * 90;
  const finalX = 480 + (globalIndex - (numMembers - 1) / 2) * 90;
  const x = startX + (finalX - startX) * travel;
  const y = 390;
  const stride =
    travel > 0 && travel < 1 ? Math.sin(frame * 0.5 + memberIndex) * 7 : 0;
  const { accepting, acceptProgress } = _getMemberAcceptState(
    context,
    groupIndex,
    memberIndex,
  );
  const { handX, handY } = _getMemberHandPosition(
    context,
    groupIndex,
    x,
    y,
    accepting,
    acceptProgress,
  );
  return {
    groupIndex,
    memberIndex,
    globalIndex,
    x,
    finalX,
    y,
    stride,
    greeting,
    accepting,
    acceptProgress,
    handX,
    handY,
  };
}

/** Returns scaled stroke half-widths and card corner radius from the theme. */
export function getReunionThemeMetrics(
  theme: ResolvedVideoTheme,
): ReunionThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    cardRadius: scales.corner(6),
  };
}

/** Creates a non-text neighbor identity for reunion geometry diagnostics. */
export function createReunionNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: VOLUNTARY_REUNION_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getReunionSlotDiagnostic(
  options: Readonly<ReunionDiagnosticOptions>,
): ReunionSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionKinds, motionNeighbor } =
    options;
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
  if (!motionKinds?.length || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

function _sampleGroupMembers(
  sampleContext: Readonly<MemberSampleContext>,
): ReunionMemberPose[] {
  const groupZeroCount = sampleContext.input.groups[0].members.length;
  return sampleContext.input.groups.flatMap((group, groupIndex) => {
    const offset = groupIndex === 0 ? 0 : groupZeroCount;
    return group.members.map((_member, memberIndex) => {
      return _sampleMemberPose(
        sampleContext,
        groupIndex,
        memberIndex,
        offset + memberIndex,
      );
    });
  });
}

function _sampleFramePose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  numMembers: number,
  stagger18: number,
): ReunionFramePose {
  const travel = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 60,
    authoredFrames: 48,
  });
  const greeting = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 108,
    authoredFrames: 22,
  });
  const sampleContext: MemberSampleContext = {
    input,
    theme,
    frame,
    travel,
    greeting,
    numMembers,
    stagger18,
  };
  return {
    frame,
    travel,
    greeting,
    accepted: [frame >= 36, frame >= 54] as const,
    members: _sampleGroupMembers(sampleContext),
  };
}

/** Samples invitation acceptances and member trajectories across 180 frames. */
export function getReunionTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ReunionFramePose[] {
  const { scaleStagger } = createVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  const stagger18 = scaleStagger(18);
  const numMembers = input.groups.reduce((sum, group) => {
    return sum + group.members.length;
  }, 0);
  return LOOP_FRAMES.map((frame) => {
    return _sampleFramePose(input, theme, frame, numMembers, stagger18);
  });
}
