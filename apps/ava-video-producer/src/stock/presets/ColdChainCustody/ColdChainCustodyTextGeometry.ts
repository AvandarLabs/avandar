import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ColdChainCustody.schema";

/** Stock preset identity for Cold Chain Custody text slots. */
export const COLD_CHAIN_CUSTODY_ITEM = "cold-chain-custody";

/** Legend copy keys grouped by visual column in Cold Chain Custody. */
export const COLD_CHAIN_LEGEND_KEYS = [
  ["logged", "review", "missing"],
  ["acknowledged", "receiptMissing"],
  ["sealIntact", "sealBroken", "sealUnknown"],
] as const;

/** One legend fact copy key in Cold Chain Custody. */
export type ColdChainLegendKey =
  (typeof COLD_CHAIN_LEGEND_KEYS)[number][number];

/** Container x positions and checkpoint visibility at one loop frame. */
export type ColdChainFramePose = Readonly<{
  frame: number;
  containerXs: readonly number[];
  checkpointVisible: ReadonlyArray<readonly boolean[]>;
}>;

type ColdChainDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type ColdChainSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const CHECKPOINT_STARTS = [22, 60, 101] as const;
const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _samplePose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
): ColdChainFramePose {
  const { scaleStagger } = createVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  const chipFrames = theme.semantic.motion.chip;
  const containerXs = input.crates.map((_crate, index) => {
    const stagger = index * scaleStagger(2);
    const first = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 36 + stagger,
      authoredFrames: 30,
    });
    const second = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 72 + stagger,
      authoredFrames: 35,
    });
    return 280 + 230 * first + 230 * second;
  });
  const checkpointVisible = input.crates.map((_crate, crateIndex) => {
    const stagger = crateIndex * scaleStagger(2);
    return CHECKPOINT_STARTS.map((startFrame) => {
      return (
        getMotionEasingProgressFromTheme({
          theme,
          kind: "reveal",
          frame,
          startFrame: startFrame + stagger,
          authoredFrames: chipFrames,
        }) > 0
      );
    });
  });
  return { frame, containerXs, checkpointVisible };
}

/** Creates a non-text neighbor identity for Cold Chain Custody slots. */
export function createColdChainNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: COLD_CHAIN_CUSTODY_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified travel easing diagnostics. */
export function getColdChainSlotDiagnostic(
  options: Readonly<ColdChainDiagnosticOptions>,
): ColdChainSlotDiagnostic | undefined {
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
  if (!motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}

/** Samples container travel and checkpoint visibility across 180 frames. */
export function getColdChainTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ColdChainFramePose[] {
  return LOOP_FRAMES.map((frame) => {
    return _samplePose(input, theme, frame);
  });
}
