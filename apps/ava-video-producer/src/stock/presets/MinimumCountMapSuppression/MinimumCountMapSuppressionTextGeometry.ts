import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { makePublicCellsFromInput } from "./makePublicCellsFromInput";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "./MinimumCountMapSuppression.schema";

/** Stock preset identity for Minimum Count Map Suppression text slots. */
export const MINIMUM_COUNT_ITEM = "minimum-count-map-suppression";
/** Half stroke width of default 1 px SVG boxes and shapes in this preset. */
export const MINIMUM_COUNT_STROKE_HALF = 0.5;
/** Width and height of every local aggregate cell and public release tile. */
export const MINIMUM_COUNT_CELL_SIZE = { width: 170, height: 88 } as const;
/** Outer dashed local sheet box in authored viewBox coordinates. */
export const LOCAL_SHEET_BOX = {
  x: 26,
  y: 155,
  width: 408,
  height: 320,
} as const;

/** Scaled stroke and corner values derived from the resolved video theme. */
export type MinimumCountThemeMetrics = {
  cellCornerRadius: number;
  emphasisStrokeHalf: number;
};

/** Position and opacity of one traveling released count at a single frame. */
export type ReleasedTokenPose = {
  index: number;
  x: number;
  y: number;
  opacity: number;
  progress: number;
};

/** Shutter heights and traveling released tokens sampled at one loop frame. */
export type MinimumCountFramePose = {
  frame: number;
  shutterHeights: readonly number[];
  releasedTokens: readonly ReleasedTokenPose[];
};

type MinimumCountDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"reveal" | "travel">;
  motionNeighbor?: TextSlotIdentity;
};

type MinimumCountSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getTokenPoseAtFrame(
  theme: ResolvedVideoTheme,
  frame: number,
  index: number,
  staggerStep: number,
): ReleasedTokenPose {
  const startFrame = 106 + index * staggerStep;
  const progress = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame,
    authoredFrames: 23,
  });
  const opacity = getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame,
    authoredFrames: theme.semantic.motion.press,
  });
  const lateral = Math.max(0, Math.min(1, (progress - 0.2) / 0.6));
  const baseline = 248 + Math.floor(index / 2) * 100;
  const fromX = 125 + (index % 2) * 190;
  const toX = 635 + (index % 2) * 190;
  const y =
    progress < 0.2
      ? baseline + 25 * (progress / 0.2)
      : progress > 0.8
        ? baseline + 25 - 25 * ((progress - 0.8) / 0.2)
        : baseline + 25;
  return {
    index,
    x: fromX + (toX - fromX) * lateral,
    y,
    opacity,
    progress,
  };
}

/** Returns scaled cell corner radius and emphasis stroke half from theme. */
export function getMinimumCountThemeMetrics(
  theme: ResolvedVideoTheme,
): MinimumCountThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    cellCornerRadius: scales.corner(theme.semantic.corner.cell),
    emphasisStrokeHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
  };
}

/** Returns the native `text.graphic.value` role without unused style props. */
export function getMinimumCountNativeValueRole(
  theme: ResolvedVideoTheme,
): ResolvedTypeStyle {
  return {
    ...theme.semantic.text.graphic.value,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

/** Creates a non-text neighbor identity for suppression diagnostics. */
export function createMinimumCountNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: MINIMUM_COUNT_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion diagnostics. */
export function getMinimumCountSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionKinds,
  motionNeighbor,
}: Readonly<MinimumCountDiagnosticOptions>):
  | MinimumCountSlotDiagnostic
  | undefined {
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
  if (!motionKinds || motionKinds.length === 0 || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Returns the local cell top-left origin for one zero-based cell index. */
export function getLocalCellOrigin(index: number): { x: number; y: number } {
  return {
    x: 40 + (index % 2) * 190,
    y: 170 + Math.floor(index / 2) * 100,
  };
}

/** Returns the public tile top-left origin for one zero-based cell index. */
export function getPublicTileOrigin(index: number): { x: number; y: number } {
  return {
    x: 550 + (index % 2) * 190,
    y: 170 + Math.floor(index / 2) * 100,
  };
}

/** Returns the public symbol obstacle box for one tile, or `undefined`. */
export function getPublicSymbolObstacle(
  status: ReturnType<typeof makePublicCellsFromInput>[number]["status"],
  origin: Readonly<{ x: number; y: number }>,
  emphasisStrokeHalf: number,
): StockObstacleBox | undefined {
  if (status === "suppressed") {
    return {
      xMin: origin.x + 68 - MINIMUM_COUNT_STROKE_HALF,
      xMax: origin.x + 102 + MINIMUM_COUNT_STROKE_HALF,
      yMin: origin.y + 60 - MINIMUM_COUNT_STROKE_HALF,
      yMax: origin.y + 84 + MINIMUM_COUNT_STROKE_HALF,
    };
  }
  if (status === "missing") {
    return {
      xMin: origin.x + 72,
      xMax: origin.x + 98,
      yMin: origin.y + 76 - emphasisStrokeHalf,
      yMax: origin.y + 76 + emphasisStrokeHalf,
    };
  }
  if (status === "zero") {
    return {
      xMin: origin.x + 75 - MINIMUM_COUNT_STROKE_HALF,
      xMax: origin.x + 95 + MINIMUM_COUNT_STROKE_HALF,
      yMin: origin.y + 66 - MINIMUM_COUNT_STROKE_HALF,
      yMax: origin.y + 86 + MINIMUM_COUNT_STROKE_HALF,
    };
  }
  return undefined;
}

/** Samples shutter heights and released-count poses over 180 loop frames. */
export function getMinimumCountTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): MinimumCountFramePose[] {
  const { scaleStagger } = createVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  const publicCells = makePublicCellsFromInput(input);
  const shutterStagger = scaleStagger(4);
  const tokenStagger = scaleStagger(2);
  return LOOP_FRAMES.map((frame) => {
    const shutterHeights = input.cells.map((cell, index) => {
      const isSuppressed =
        cell.count !== null && cell.count > 0 && cell.count < input.minimum;
      if (!isSuppressed) {
        return 0;
      }
      const shutter = getMotionEasingProgressFromTheme({
        theme,
        kind: "reveal",
        frame,
        startFrame: 51 + index * shutterStagger,
        authoredFrames: 34,
      });
      return 30 * shutter;
    });
    const releasedTokens = publicCells.flatMap((cell) => {
      return cell.value === undefined
        ? []
        : [_getTokenPoseAtFrame(theme, frame, cell.index, tokenStagger)];
    });
    return { frame, shutterHeights, releasedTokens };
  });
}
