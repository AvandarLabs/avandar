import { propEq } from "@avandar/utils";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./PluginCapabilityInstall.schema";

/** Stock preset identity for Plugin Capability Install text slots. */
export const PLUGIN_INSTALL_ITEM = "plugin-capability-install";
/** Half of the literal 1 px stroke on cards, stencil, socket, and body. */
export const PLUGIN_UNIT_HALF_STROKE = 0.5;
/** Authored starting y of the utility module before installation. */
export const PLUGIN_UTILITY_START_Y = 78;
/** Authored settled y of the utility module inside the socket. */
export const PLUGIN_UTILITY_SEATED_Y = 197;

/** Scaled stroke half-width and box corner radii from the resolved theme. */
export type PluginInstallThemeMetrics = {
  defaultHalf: number;
  recordCornerRadius: number;
  stencilCornerRadius: number;
  socketCornerRadius: number;
  utilityCornerRadius: number;
};

type PluginSocketStatusKey = "emptySocket" | "installed" | "deferred";

/** Complete visibility and utility-travel state at one loop frame. */
export type PluginInstallFramePose = {
  frame: number;
  decisionVisible: boolean;
  stencilVisible: boolean;
  utilityVisible: boolean;
  installation: number;
  utilityY: number;
  socketStatus: PluginSocketStatusKey;
  talliesVisible: boolean;
  barProgress: number;
  tallyMarkVisible: boolean[];
};

type PluginInstallDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "reveal">;
};

type PluginInstallSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const RECORD_CORNER = 5;
const DECISION_FRAMES = 43;
const UTILITY_FADE_FRAMES = 30;
const INSTALL_FRAMES = 34;
const BAR_FRAMES = 41;
const TALLY_MARK_FRAMES = 20;
const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Returns scaled tally stroke half-width and rounded-box radii. */
export function getPluginInstallThemeMetrics(
  theme: ResolvedVideoTheme,
): PluginInstallThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    recordCornerRadius: scales.corner(RECORD_CORNER),
    stencilCornerRadius: scales.corner(theme.semantic.corner.cell),
    socketCornerRadius: scales.corner(theme.semantic.corner.card),
    utilityCornerRadius: scales.corner(theme.semantic.corner.label),
  };
}

/** Creates a non-text neighbor identity for plugin-install diagnostics. */
export function createPluginInstallNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: PLUGIN_INSTALL_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getPluginInstallSlotDiagnostic(
  options: Readonly<PluginInstallDiagnosticOptions>,
): PluginInstallSlotDiagnostic | undefined {
  const {
    theme,
    boxNeighbor,
    shapeNeighbor,
    motionNeighbor,
    motionKinds = ["travel", "reveal"],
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
  if (!motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

function _getRevealProgress(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame,
    authoredFrames,
  });
}

function _getSocketStatusKey(
  choice: Input["installation"]["choice"],
  frame: number,
  installation: number,
): PluginSocketStatusKey {
  if (installation === 1) {
    return "installed";
  }
  return choice === "defer" && frame >= 56 ? "deferred" : "emptySocket";
}

function _getTallyMarkVisibility(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  talliesVisible: boolean,
): boolean[] {
  return input.records.map((record) => {
    if (!talliesVisible) {
      return false;
    }
    const sourceIndex = input.records.findIndex(propEq("id", record.id));
    return (
      _getRevealProgress(
        theme,
        frame,
        91 + sourceIndex * 3,
        TALLY_MARK_FRAMES,
      ) > 0
    );
  });
}

function _getInstallationProgress(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
): number {
  if (input.installation.choice !== "install") {
    return 0;
  }
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 56,
    authoredFrames: INSTALL_FRAMES,
  });
}

function _getFramePose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
): PluginInstallFramePose {
  const { motion } = theme.semantic;
  const revealDuration = motion.reveal.duration ?? motion.panel;
  const isInstall = input.installation.choice === "install";
  const installation = _getInstallationProgress(input, theme, frame);
  const utilityY =
    PLUGIN_UTILITY_START_Y +
    (PLUGIN_UTILITY_SEATED_Y - PLUGIN_UTILITY_START_Y) * installation;
  const hasTallies = isInstall && frame >= 91;
  const talliesVisible =
    hasTallies && _getRevealProgress(theme, frame, 91, revealDuration) > 0;
  return {
    frame,
    decisionVisible: _getRevealProgress(theme, frame, 12, DECISION_FRAMES) > 0,
    stencilVisible:
      isInstall && _getRevealProgress(theme, frame, 56, INSTALL_FRAMES) > 0,
    utilityVisible:
      frame >= 12 &&
      _getRevealProgress(theme, frame, 12, UTILITY_FADE_FRAMES) > 0,
    installation,
    utilityY,
    socketStatus: _getSocketStatusKey(
      input.installation.choice,
      frame,
      installation,
    ),
    talliesVisible,
    barProgress: hasTallies
      ? _getRevealProgress(theme, frame, 91, BAR_FRAMES)
      : 0,
    tallyMarkVisible: _getTallyMarkVisibility(
      input,
      theme,
      frame,
      talliesVisible,
    ),
  };
}

function _buildPoseKey(pose: Readonly<PluginInstallFramePose>): string {
  return [
    pose.decisionVisible,
    pose.stencilVisible,
    pose.utilityVisible,
    pose.installation,
    pose.socketStatus,
    pose.talliesVisible,
    pose.barProgress,
    pose.tallyMarkVisible.join(","),
  ].join("|");
}

/**
 * Evaluates deduplicated visibility, socket-status, and utility-travel poses
 * across frames `0..179` for `plugin-capability-install`.
 */
export function getPluginInstallTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): PluginInstallFramePose[] {
  const seen = new Set<string>();
  return LOOP_FRAMES.flatMap((frame) => {
    const pose = _getFramePose(input, theme, frame);
    const key = _buildPoseKey(pose);
    if (seen.has(key)) {
      return [];
    }
    seen.add(key);
    return [pose];
  });
}
