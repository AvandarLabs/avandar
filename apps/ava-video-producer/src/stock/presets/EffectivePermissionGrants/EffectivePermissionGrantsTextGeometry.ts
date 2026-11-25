import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { EffectivePermissionGrantsShared } from "./EffectivePermissionGrantsShared";
import { getEffectiveRoleFromInput } from "./getEffectiveRoleFromInput";
import { PermissionLadderShared } from "./PermissionLadder/PermissionLadderShared";
import { PermissionRoles } from "./PermissionRoles";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./EffectivePermissionGrants.schema";

/** Stock preset identity for Effective Permission Grants text slots. */
export const PERMISSION_ITEM = "effective-permission-grants";
/** Half of the literal 1 px stroke on unscaled rank, rail, and link paths. */
export const PERMISSION_UNIT_HALF_STROKE = 0.5;
/** Exact horizontal miter protrusion of the `v20 l16 -10 Z` notch apex. */
export const PERMISSION_NOTCH_RIGHT_PROTRUSION =
  (PERMISSION_UNIT_HALF_STROKE * Math.hypot(16, 10)) / 10;
/** Exact vertical miter protrusion at the notch triangle's left corners. */
export const PERMISSION_NOTCH_VERTICAL_PROTRUSION =
  (PERMISSION_UNIT_HALF_STROKE * Math.hypot(16, 10) + 5) / 16;

/** Scaled stroke metrics used by Effective Permission Grants shapes. */
export type PermissionThemeMetrics = {
  emphasisHalf: number;
};

/** Grant token and gate pose for one candidate grant at one frame. */
export type PermissionGrantPose = {
  index: number;
  x: number;
  y: number;
  closure: number;
  isExcluded: boolean;
  tokenVisible: boolean;
  labelVisible: boolean;
};

/** Complete visibility and animated coordinate snapshot at one loop frame. */
export type PermissionFramePose = {
  frame: number;
  resultY: number;
  gateVisible: boolean;
  resultLinkVisible: boolean;
  verdictVisible: boolean;
  grants: PermissionGrantPose[];
};

type PermissionDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
  motionKinds: ReadonlyArray<"travel" | "reveal">;
};

type PermissionSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type GrantPoseOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  frame: number;
  listStagger: number;
  index: number;
};

type FramePoseOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  frame: number;
  listStagger: number;
  effectiveRankY: number;
};

const CLIMB_FRAMES = 31;
const CLOSE_FRAMES = 39;
const RISE_FRAMES = 38;
const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Returns scaled emphasis stroke half-width from the resolved theme. */
export function getPermissionThemeMetrics(
  theme: ResolvedVideoTheme,
): PermissionThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
  };
}

/** Creates a non-text neighbor identity for permission-grant diagnostics. */
export function createPermissionNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: PERMISSION_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-shape or uncertified motion easing diagnostics for a slot. */
export function getPermissionSlotDiagnostic(
  options: Readonly<PermissionDiagnosticOptions>,
): PermissionSlotDiagnostic | undefined {
  const { theme, shapeNeighbor, motionNeighbor, motionKinds } = options;
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

function _getGrantPoseAtFrame(
  options: Readonly<GrantPoseOptions>,
): PermissionGrantPose {
  const { input, theme, frame, listStagger, index } = options;
  const grant = input.grants[index];
  const isExcluded =
    !grant.eligible || (input.restricted && grant.kind === "app-default");
  const stagger = index * listStagger;
  const placement = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 13 + stagger,
    authoredFrames: CLIMB_FRAMES,
  });
  const closure = isExcluded
    ? getMotionEasingProgressFromTheme({
        theme,
        kind: "travel",
        frame,
        startFrame: 53 + stagger,
        authoredFrames: CLOSE_FRAMES,
      })
    : 0;
  const visibility = input.showExcludedGrants ? 1 : 1 - closure;
  return {
    index,
    x: 255 + index * 90,
    y: 440 + (440 - PermissionRoles.rank[grant.role] * 90 - 440) * placement,
    closure,
    isExcluded,
    tokenVisible: visibility > 0,
    labelVisible: visibility > 0,
  };
}

function _getFramePose(
  options: Readonly<FramePoseOptions>,
): PermissionFramePose {
  const { input, theme, frame, listStagger, effectiveRankY } = options;
  const resultProgress = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 101,
    authoredFrames: RISE_FRAMES,
  });
  const gateOpacity = getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame: 53,
    authoredFrames: theme.semantic.motion.whip,
  });
  const linkOpacity = getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame: 132,
    authoredFrames: PermissionLadderShared.LINK_FRAMES,
  });
  const verdictOpacity = getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame: 139,
    authoredFrames: EffectivePermissionGrantsShared.VERDICT_FRAMES,
  });
  return {
    frame,
    resultY: 440 + (effectiveRankY - 440) * resultProgress,
    gateVisible: gateOpacity > 0,
    resultLinkVisible: linkOpacity > 0,
    verdictVisible: verdictOpacity > 0,
    grants: input.grants.map((_grant, index) => {
      return _getGrantPoseAtFrame({ input, theme, frame, listStagger, index });
    }),
  };
}

function _buildPoseKey(pose: Readonly<PermissionFramePose>): string {
  const grantsKey = pose.grants
    .map((grant) => {
      return `${grant.y}:${grant.closure}:${grant.tokenVisible}`;
    })
    .join(",");
  return `${pose.resultY}|${pose.gateVisible}|${pose.resultLinkVisible}|${pose.verdictVisible}|${grantsKey}`;
}

/**
 * Evaluates deduplicated visibility and motion poses across frames `0..179`
 * for `effective-permission-grants` using exact theme motion tokens.
 */
export function getEffectivePermissionGrantsTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): PermissionFramePose[] {
  const { scaleStagger } = createVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  const listStagger = scaleStagger(theme.semantic.motion.stagger.list);
  const effective = getEffectiveRoleFromInput(input);
  const effectiveRankY = 440 - PermissionRoles.rank[effective] * 90;
  const seen = new Set<string>();
  return LOOP_FRAMES.flatMap((frame) => {
    const pose = _getFramePose({
      input,
      theme,
      frame,
      listStagger,
      effectiveRankY,
    });
    const key = _buildPoseKey(pose);
    if (seen.has(key)) {
      return [];
    }
    seen.add(key);
    return [pose];
  });
}
