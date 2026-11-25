import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./PortableWorkTransfer.schema";

/** Stock preset identity for Portable Work Transfer text slots. */
export const TRANSFER_ITEM = "portable-work-transfer";
/** Half of the literal 1 px stroke on artifact bodies, icons, and cover. */
export const TRANSFER_UNIT_HALF_STROKE = 0.5;
const TRANSFER_FOLIO_START_X = 350;
/** Authored x coordinate of the folio after travel settles. */
export const TRANSFER_FOLIO_END_X = 640;

/** Scaled stroke half-widths and corner radii from the resolved theme. */
export type TransferThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  heavyHalf: number;
  personStrokeHalf: number;
  chipCornerRadius: number;
  cellCornerRadius: number;
};

type TransferCaptionSlotId =
  | "labels.copies"
  | "labels.portable"
  | "labels.received"
  | "labels.pending";

/** Complete folio, copy, cover, and owner-hand pose at one loop frame. */
export type TransferFramePose = {
  frame: number;
  folioX: number;
  opening: number;
  isCoverClosed: boolean;
  coverWidth: number;
  copiesVisible: boolean;
  copyXs: number[];
  ownerX: number;
  handX: number;
  handY: number;
  activeCaptionId: TransferCaptionSlotId;
};

type TransferDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type TransferSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Returns scaled stroke half-widths and chip/cell corner radii. */
export function getTransferThemeMetrics(
  theme: ResolvedVideoTheme,
): TransferThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    personStrokeHalf: scales.stroke(2.5) / 2,
    chipCornerRadius: scales.corner(theme.semantic.corner.chip),
    cellCornerRadius: scales.corner(theme.semantic.corner.cell),
  };
}

/** Creates a non-text neighbor identity for work-transfer diagnostics. */
export function createTransferNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: TRANSFER_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified travel easing diagnostics. */
export function getTransferSlotDiagnostic(
  options: Readonly<TransferDiagnosticOptions>,
): TransferSlotDiagnostic | undefined {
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

function _getActiveCaptionId(
  transferState: Input["transferState"],
  frame: number,
): TransferCaptionSlotId {
  if (frame < 93) {
    return "labels.copies";
  }
  if (frame < 130) {
    return "labels.portable";
  }
  return transferState === "accepted" ? "labels.received" : "labels.pending";
}

function _getCopyXs(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  folioX: number,
): number[] {
  const { scaleStagger } = createVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  const count = input.artifacts.length;
  return input.artifacts.map((_artifact, index) => {
    const packing = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 43 + (index * scaleStagger(36)) / count,
      authoredFrames: 12,
    });
    const placement =
      input.transferState === "accepted"
        ? getMotionEasingProgressFromTheme({
            theme,
            kind: "travel",
            frame,
            startFrame: 124 + (index * scaleStagger(6)) / count,
            authoredFrames: 6 / count,
          })
        : 0;
    const packedX = 50 + (folioX + 12 - 50) * packing;
    return packedX + (350 - packedX) * placement;
  });
}

function _getHandPosition(
  input: Readonly<Input>,
  frame: number,
  folioX: number,
  copyXs: readonly number[],
): { handX: number; handY: number } {
  const count = input.artifacts.length;
  const activeIndex = Math.min(
    count - 1,
    Math.max(0, Math.floor((frame - 43) / (36 / count))),
  );
  const isPacking = frame >= 43 && frame < 92;
  const isUnloading =
    input.transferState === "accepted" && frame >= 124 && frame < 130;
  const unloadingIndex = Math.min(
    count - 1,
    Math.floor(((frame - 124) * count) / 6),
  );
  if (!isPacking && !isUnloading) {
    return { handX: folioX + 125, handY: 195 };
  }
  const handledIndex = isUnloading ? unloadingIndex : activeIndex;
  return {
    handX: copyXs[handledIndex] + 120,
    handY: 210 + handledIndex * 86,
  };
}

function _getFramePose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
): TransferFramePose {
  const travel = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 93,
    authoredFrames: 22,
  });
  const folioX =
    TRANSFER_FOLIO_START_X +
    (TRANSFER_FOLIO_END_X - TRANSFER_FOLIO_START_X) * travel;
  const opening =
    input.transferState === "accepted"
      ? getMotionEasingProgressFromTheme({
          theme,
          kind: "travel",
          frame,
          startFrame: 115,
          authoredFrames: theme.semantic.motion.panel,
        })
      : 0;
  const copyXs = _getCopyXs(input, theme, frame, folioX);
  const { handX, handY } = _getHandPosition(input, frame, folioX, copyXs);
  return {
    frame,
    folioX,
    opening,
    isCoverClosed: frame >= 92 && opening === 0,
    coverWidth: frame >= 92 ? 264 * (1 - opening) : 0,
    copiesVisible: frame >= 43,
    copyXs,
    ownerX: folioX - 20,
    handX,
    handY,
    activeCaptionId: _getActiveCaptionId(input.transferState, frame),
  };
}

function _buildPoseKey(pose: Readonly<TransferFramePose>): string {
  return [
    pose.folioX,
    pose.opening,
    pose.isCoverClosed,
    pose.copiesVisible,
    pose.copyXs.join(","),
    pose.handX,
    pose.handY,
    pose.activeCaptionId,
  ].join("|");
}

/**
 * Evaluates deduplicated folio, copy, cover, and owner-hand snapshots across
 * frames `0..179` for `portable-work-transfer`.
 */
export function getTransferTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TransferFramePose[] {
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
