import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoMotionFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getWidgetRectFromInput } from "./getWidgetRectFromInput";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./DashboardSlotAssembly.schema";

/** Stock preset identity for Dashboard Slot Assembly text slots. */
export const DASHBOARD_ASSEMBLY_ITEM = "dashboard-slot-assembly";

/** Axis-aligned rectangle returned by `getWidgetRectFromInput`. */
export type DashboardRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Scaled stroke half-widths and radii for Dashboard Slot Assembly. */
export type DashboardThemeMetrics = {
  boardHalf: number;
  featuredHalf: number;
  supportingHalf: number;
  guideHalf: number;
  panelRadius: number;
  chipRadius: number;
};

/** Per-frame visibility, guide progress, and widget rects across 180 frames. */
export type DashboardFramePose = {
  frame: number;
  boardVisible: boolean;
  scopeVisible: boolean;
  guideVisible: boolean;
  guideProgress: number;
  widgetVisible: readonly boolean[];
  widgetRects: readonly DashboardRect[];
};

type DashboardDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type DashboardSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getProgress(
  theme: ResolvedVideoTheme,
  kind: "reveal" | "exit",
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

/** Returns scaled stroke half-widths and corner radii from the active theme. */
export function getDashboardThemeMetrics(
  theme: ResolvedVideoTheme,
): DashboardThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const { stroke, corner } = theme.semantic;
  return {
    boardHalf: scales.stroke(stroke.default) / 2,
    featuredHalf: scales.stroke(stroke.default) / 2,
    supportingHalf: scales.stroke(stroke.outline) / 2,
    guideHalf: scales.stroke(stroke.hairline) / 2,
    panelRadius: scales.corner(corner.cell),
    chipRadius: scales.corner(corner.chip),
  };
}

/** Creates a non-text neighbor identity for Dashboard diagnostics. */
export function createDashboardNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: DASHBOARD_ASSEMBLY_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified travel/reveal/exit diagnostics. */
export function getDashboardSlotDiagnostic(
  options: Readonly<DashboardDiagnosticOptions>,
): DashboardSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor } = options;
  if (theme.semantic.sketch.box.roughness > 0) {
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
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel", "reveal", "exit"],
    neighbors: [motionNeighbor],
  });
}

/** Returns paint order indices matching `DashboardSlotAssembly` render sort. */
export function getDashboardPaintOrderIndices(
  input: Readonly<Input>,
): number[] {
  const featuredIndex = input.widgets.findIndex((widget) => {
    return widget.id === input.featuredWidgetId;
  });
  return [
    featuredIndex,
    ...input.widgets
      .map((_widget, index) => {
        return index;
      })
      .filter((index) => {
        return index !== featuredIndex;
      }),
  ];
}

type FramePoseOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  videoMotion: ReturnType<typeof makeVideoMotionFromTokens>;
  staggerList: number;
  revealAuthored: number;
  frame: number;
};

function _getFramePose(
  options: Readonly<FramePoseOptions>,
): DashboardFramePose {
  const { input, theme, videoMotion, staggerList, revealAuthored, frame } =
    options;
  const { motion } = theme.semantic;
  const guideReveal = _getProgress(theme, "reveal", frame, 48, revealAuthored);
  const guideExit = _getProgress(theme, "exit", frame, 112, motion.hero);
  return {
    frame,
    boardVisible: _getProgress(theme, "reveal", frame, 12, revealAuthored) > 0,
    scopeVisible: _getProgress(theme, "reveal", frame, 112, motion.hero) > 0,
    guideVisible:
      input.showGuides && frame < 130 && guideReveal * (1 - guideExit) > 0,
    guideProgress: _getProgress(theme, "reveal", frame, 48, 16),
    widgetVisible: input.widgets.map((_widget, index) => {
      return (
        _getProgress(
          theme,
          "reveal",
          frame,
          12 + index * staggerList,
          revealAuthored,
        ) > 0
      );
    }),
    widgetRects: input.widgets.map((widget) => {
      return getWidgetRectFromInput({
        input,
        widgetId: widget.id,
        frame,
        motion: videoMotion,
      });
    }),
  };
}

/** Samples visibility, guide extent, and widget rects across 180 frames. */
export function getDashboardTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): DashboardFramePose[] {
  const { motion } = theme.semantic;
  const scales = createVideoMotionScalesFromTokens(motion);
  const videoMotion = makeVideoMotionFromTokens(motion);
  const staggerList = scales.scaleStagger(motion.stagger.list);
  const revealAuthored = motion.reveal.duration ?? motion.panel;
  return LOOP_FRAMES.map((frame) => {
    return _getFramePose({
      input,
      theme,
      videoMotion,
      staggerList,
      revealAuthored,
      frame,
    });
  });
}
