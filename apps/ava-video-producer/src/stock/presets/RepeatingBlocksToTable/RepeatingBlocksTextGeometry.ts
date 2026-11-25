import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getStockSlotLineBounds } from "../../primitives/getStockSlotLineBounds";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import { BLOCK_SLIDE_PLANS } from "./blockSlidePlans";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./RepeatingBlocksToTable.schema";

/** Stock preset identity for Repeating Blocks To Table slots. */
export const BLOCKS_ITEM = "repeating-blocks-to-table";
/** Half of the literal 1 px stroke on transfer cells and block rules. */
export const BLOCKS_UNIT_HALF_STROKE = 0.5;
const BLOCKS_CELL_CORNER = 5;
/** Authored height of every transfer cell rectangle. */
export const BLOCKS_CELL_HEIGHT = 108;

/** Scaled corner radius derived from the resolved theme. */
export type BlocksThemeMetrics = {
  cellRadius: number;
};

/** 2D horizontal and vertical ink band in canvas coordinates. */
export type BlocksLineBand = {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
};

/** Transfer cell position and width at one frame of the 180-frame loop. */
export type BlocksCellPose = {
  x: number;
  y: number;
  width: number;
};

type BlocksSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type BlocksDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"reveal" | "travel">;
  motionNeighbor?: TextSlotIdentity;
};

/** Returns scaled cell corner radius from the resolved theme. */
export function getBlocksThemeMetrics(
  theme: ResolvedVideoTheme,
): BlocksThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    cellRadius: scales.corner(BLOCKS_CELL_CORNER),
  };
}

/** Builds the native `text.graphic.smallCaption` role without unused props. */
export function getBlocksNativeSmallCaptionRole(
  theme: ResolvedVideoTheme,
): ResolvedTypeStyle {
  const smallCaption = theme.semantic.text.graphic.smallCaption;
  return {
    ...smallCaption,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

/** Measures non-empty 2D line bands for single-line and wrapped slots. */
export function getBlocksVerticalBands(slot: TextSlot): BlocksLineBand[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

/** Returns the bounding envelope of a non-empty list of 2D line bands. */
export function getBlocksBandsEnvelope(
  bands: readonly BlocksLineBand[],
): BlocksLineBand {
  return bands.reduce(
    (envelope, band) => {
      return {
        xMin: Math.min(envelope.xMin, band.xMin),
        xMax: Math.max(envelope.xMax, band.xMax),
        yMin: Math.min(envelope.yMin, band.yMin),
        yMax: Math.max(envelope.yMax, band.yMax),
      };
    },
    {
      xMin: Number.POSITIVE_INFINITY,
      xMax: Number.NEGATIVE_INFINITY,
      yMin: Number.POSITIVE_INFINITY,
      yMax: Number.NEGATIVE_INFINITY,
    },
  );
}

/** Creates a non-text neighbor identity for repeating-blocks diagnostics. */
export function createBlocksNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: BLOCKS_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getBlocksSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionKinds = ["travel"],
  motionNeighbor,
}: Readonly<BlocksDiagnosticOptions>): BlocksSlotDiagnostic | undefined {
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

const BLOCKS_LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/**
 * Returns true when fading source block headings (`1 - ramp(96, panel)`)
 * overlap in time with revealing table copy (`reveal(106)`).
 */
export function getBlocksSourceAndResultCoexist(
  theme: ResolvedVideoTheme,
): boolean {
  const { motion } = theme.semantic;
  const revealDuration = motion.reveal.duration ?? motion.panel;
  return BLOCKS_LOOP_FRAMES.some((frame) => {
    const sourceFade = getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame: 96,
      authoredFrames: motion.panel,
    });
    const resultReveal = getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame: 106,
      authoredFrames: revealDuration,
    });
    return 1 - sourceFade > 0 && resultReveal > 0;
  });
}

type BlocksBoxEdges = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/** Clamps a rectangle from four explicit edges while enforcing 0.01 px min. */
export function createBlocksBounds(
  edges: Readonly<BlocksBoxEdges>,
): StockTextRectangle {
  return {
    x: edges.left,
    y: edges.top,
    width: Math.max(0.01, edges.right - edges.left),
    height: Math.max(0.01, edges.bottom - edges.top),
  };
}

/** Returns true when two half-open 1D intervals strictly overlap. */
export function doBlocksIntervalsOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
): boolean {
  return endA > startB && startA < endB;
}

function _applySlideStep(
  theme: ResolvedVideoTheme,
  frame: number,
  departure: number,
  duration: number,
  move: readonly number[],
): { x: number; top: number } {
  const progress = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: departure,
    authoredFrames: duration * theme.semantic.motion.tempo,
  });
  const fromX = 92 + (move[0] % 4) * 208;
  const toX = 92 + (move[1] % 4) * 208;
  const fromTop = 240 + Math.floor(move[0] / 4) * 112;
  const toTop = 240 + Math.floor(move[1] / 4) * 112;
  return {
    x: fromX + (toX - fromX) * progress,
    top: fromTop + (toTop - fromTop) * progress,
  };
}

/**
 * Evaluates transfer cell geometry at `frame` using theme travel easing
 * without importing renderer motion hooks.
 */
export function getBlocksCellPoseFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  blockIndex: number,
  fieldIndex: number,
  frame: number,
): BlocksCellPose {
  const compression = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 56,
    authoredFrames: 5,
  });
  const token = 1 + blockIndex * input.fields.length + fieldIndex;
  const plan =
    BLOCK_SLIDE_PLANS[`${input.blocks.length}:${input.fields.length}`];
  const duration = 35 / plan.length;
  const startX = 52 + blockIndex * 294;
  const startTop = 171 + fieldIndex * 112;
  const position = plan.reduce(
    (current, moves, stepIndex) => {
      const departure = 61 + stepIndex * duration;
      const move = moves.find((candidate) => {
        return candidate[2] === token;
      });
      return !move || frame < departure
        ? current
        : _applySlideStep(theme, frame, departure, duration, move);
    },
    {
      x: startX + (300 + blockIndex * 208 - startX) * compression,
      top: startTop + (240 + fieldIndex * 112 - startTop) * compression,
    },
  );
  return {
    x: position.x,
    y: position.top + 44,
    width: 268 + (192 - 268) * compression,
  };
}
