import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./OfflineLedger.schema";

/** Stock preset identity for Offline Ledger text slots. */
export const OFFLINE_LEDGER_ITEM = "offline-ledger";

/** Half-width of unscaled 1 px SVG strokes in Offline Ledger. */
export const LEDGER_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths and corner radii for Offline Ledger. */
export type LedgerThemeMetrics = {
  casingHalf: number;
  emphasisHalf: number;
  casingRadius: number;
  pageRadius: number;
};

/** Connection, entry visibility, and storage impression state at one frame. */
export type LedgerFramePose = {
  frame: number;
  connection: number;
  isOnline: boolean;
  entryVisible: readonly boolean[];
  impressions: ReadonlyArray<{ mounted: boolean; y: number }>;
};

type LedgerDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type LedgerSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getImpressionPose(
  theme: ResolvedVideoTheme,
  frame: number,
  index: number,
  isVisible: boolean,
): { mounted: boolean; y: number } {
  const pressAt = 44 + index * 16;
  if (!isVisible || frame < pressAt) {
    return { mounted: false, y: 422 };
  }
  const progress = getMotionEasingProgressFromTheme({
    theme,
    kind: "entrance",
    frame,
    startFrame: pressAt,
    authoredFrames: theme.semantic.motion.chip,
  });
  return { mounted: true, y: 422 + (448 - 422) * progress };
}

/** Returns scaled stroke half-widths and corner radii from the active theme. */
export function getLedgerThemeMetrics(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): LedgerThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const rawCasingCorner =
    input.deviceShape === "notebook" ? theme.semantic.corner.chip : 22;
  return {
    casingHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    casingRadius: scales.corner(rawCasingCorner),
    pageRadius: scales.corner(3),
  };
}

/** Creates a non-text neighbor identity for ledger geometry diagnostics. */
export function createLedgerNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: OFFLINE_LEDGER_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getLedgerSlotDiagnostic(
  options: Readonly<LedgerDiagnosticOptions>,
): LedgerSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor } = options;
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
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["exit", "reveal", "entrance"],
    neighbors: [motionNeighbor],
  });
}

/** Samples connection, entry visibility, and impressions across 180 frames. */
export function getLedgerTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): LedgerFramePose[] {
  const { tempo, whip } = theme.semantic.motion;
  return LOOP_FRAMES.map((frame) => {
    const collapse = getMotionEasingProgressFromTheme({
      theme,
      kind: "exit",
      frame,
      startFrame: 30,
      authoredFrames: 6 * tempo,
    });
    const entryVisible = input.entries.map((_entry, index) => {
      return (
        getMotionEasingProgressFromTheme({
          theme,
          kind: "reveal",
          frame,
          startFrame: 36 + index * 16,
          authoredFrames: whip,
        }) > 0
      );
    });
    const impressions = input.entries.map((_entry, index) => {
      return _getImpressionPose(
        theme,
        frame,
        index,
        input.showStorageImpressions,
      );
    });
    return {
      frame,
      connection: 1 - collapse,
      isOnline: frame < 36,
      entryVisible,
      impressions,
    };
  });
}
