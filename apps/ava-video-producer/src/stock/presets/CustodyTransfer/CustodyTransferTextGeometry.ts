import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import {
  ACCEPT_CUE,
  SUPPORT_STROKE,
  TRANSFER_CUE,
  WITHDRAW_CUE,
} from "./custodyShape";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./CustodyTransfer.schema";

/** Stock preset identity for Custody Transfer text slots. */
export const CUSTODY_TRANSFER_ITEM = "custody-transfer";

/** Scaled stroke half-widths for Custody Transfer geometry. */
export type CustodyThemeMetrics = {
  bracketHalf: number;
  supportHalf: number;
  objectHalf: number;
  emphasisHalf: number;
};

/** Per-frame visibility and moving coordinates for Custody Transfer. */
export type CustodyFramePose = {
  frame: number;
  senderSupportVisible: boolean;
  recipientSupportVisible: boolean;
  objectVisible: boolean;
  captionsVisible: boolean;
  sealVisible: boolean;
  senderSupportEndX: number;
  recipientSupportStartX: number;
  markerCenterX: number;
};

type CustodyDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type CustodySlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

const BRACKET_STROKE = 6;
const CONTACT_FRAMES = 24;
const WITHDRAW_FRAMES = 20;

function _getProgress(
  theme: ResolvedVideoTheme,
  kind: "travel" | "reveal",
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

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

/** Returns scaled stroke half-widths for Custody Transfer shapes. */
export function getCustodyThemeMetrics(
  theme: ResolvedVideoTheme,
): CustodyThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    bracketHalf: scales.stroke(BRACKET_STROKE) / 2,
    supportHalf: scales.stroke(SUPPORT_STROKE) / 2,
    objectHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
  };
}

/** Creates a non-text neighbor identity for Custody Transfer diagnostics. */
export function createCustodyNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CUSTODY_TRANSFER_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified travel/reveal easing diagnostics. */
export function getCustodySlotDiagnostic(
  options: Readonly<CustodyDiagnosticOptions>,
): CustodySlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor } = options;
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel", "reveal"],
    neighbors: [motionNeighbor],
  });
}

/** Samples visibility and moving support/marker poses across 180 frames. */
export function getCustodyTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): CustodyFramePose[] {
  const { motion } = theme.semantic;
  const accepted = input.outcome === "accepted";
  const revealAuthored = motion.reveal.duration ?? motion.panel;
  const sealAuthored = (TRANSFER_CUE - ACCEPT_CUE) * motion.tempo;
  const markerAuthored = (WITHDRAW_CUE - TRANSFER_CUE) * motion.tempo;
  return LOOP_FRAMES.map((frame) => {
    const contact = _getProgress(theme, "travel", frame, 36, CONTACT_FRAMES);
    const withdraw = accepted
      ? _getProgress(theme, "travel", frame, WITHDRAW_CUE, WITHDRAW_FRAMES)
      : 0;
    const transfer = accepted
      ? _getProgress(theme, "travel", frame, TRANSFER_CUE, markerAuthored)
      : 0;
    const sealOpacity = accepted
      ? _getProgress(theme, "reveal", frame, ACCEPT_CUE, sealAuthored)
      : 0;
    return {
      frame,
      senderSupportVisible:
        _getProgress(theme, "reveal", frame, 12, revealAuthored) > 0,
      objectVisible:
        _getProgress(theme, "reveal", frame, 14, revealAuthored) > 0,
      recipientSupportVisible:
        _getProgress(theme, "reveal", frame, 16, revealAuthored) > 0,
      captionsVisible:
        _getProgress(theme, "reveal", frame, 18, revealAuthored) > 0,
      sealVisible: sealOpacity > 0,
      senderSupportEndX: _mix(withdraw, 480, 240),
      recipientSupportStartX: _mix(contact, 720, 480),
      markerCenterX: _mix(transfer, 240, 720),
    };
  });
}
