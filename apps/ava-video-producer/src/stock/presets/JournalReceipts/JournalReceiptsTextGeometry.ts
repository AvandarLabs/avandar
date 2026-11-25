import { propEq } from "@avandar/utils";
import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import {
  LABELS_CUE,
  OPEN_CUE,
  RECEIPT_CUE,
  RECEIPT_STAGGER_FRAMES,
  REGISTER_CUE,
} from "./journalTiming";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./JournalReceipts.schema";

/** Stock preset identity for Journal Receipts text slots. */
export const JOURNAL_RECEIPTS_ITEM = "journal-receipts";

/** Half-width of unscaled 1 px SVG path strokes in Journal Receipts. */
export const JOURNAL_UNIT_HALF_STROKE = 0.5;

/** Scaled spine stroke half-width for Journal Receipts. */
export type JournalThemeMetrics = {
  spineHalf: number;
};

/** Schedule and target entry index for one authored receipt. */
export type JournalReceiptSchedule = {
  receiptIndex: number;
  entryIndex: number;
  leaveAt: number;
  isMountedInLoop: boolean;
};

/** Tab and receipt geometry sampled at one loop frame. */
export type JournalFramePose = {
  frame: number;
  tabOrigins: ReadonlyArray<{ x: number; y: number }>;
  tabRises: readonly number[];
  receipts: ReadonlyArray<{ mounted: boolean; x: number; y: number }>;
};

type JournalDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type JournalSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getUnscaledProgress(
  theme: ResolvedVideoTheme,
  kind: "entrance" | "travel",
  frame: number,
  startFrame: number,
  unscaledDuration: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind,
    frame,
    startFrame,
    authoredFrames: unscaledDuration * theme.semantic.motion.tempo,
  });
}

function _getTabOrigin(
  index: number,
  opening: number,
  foldDirection: Input["foldDirection"],
): { x: number; y: number } {
  return foldDirection === "horizontal"
    ? { x: 46 + index * (28 + (152 - 28) * opening), y: 230 }
    : { x: 110, y: 192 + index * (12 + (66 - 12) * opening) };
}

function _getReceiptTarget(
  entryIndex: number,
  foldDirection: Input["foldDirection"],
): { x: number; y: number } {
  return foldDirection === "horizontal"
    ? { x: 46 + entryIndex * 152, y: 392 }
    : { x: 430, y: 192 + entryIndex * 66 };
}

/** Returns scaled spine stroke half-width from the active theme. */
export function getJournalThemeMetrics(
  theme: ResolvedVideoTheme,
): JournalThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return { spineHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2 };
}

/** Creates a non-text neighbor identity for journal geometry diagnostics. */
export function createJournalNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: JOURNAL_RECEIPTS_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-shape or uncertified entrance/travel easing diagnostics. */
export function getJournalSlotDiagnostic(
  options: Readonly<JournalDiagnosticOptions>,
): JournalSlotDiagnostic | undefined {
  const { theme, shapeNeighbor, motionNeighbor } = options;
  if (theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["entrance", "travel"],
    neighbors: [motionNeighbor],
  });
}

/** Computes launch cue and loop mount status for every authored receipt. */
export function getJournalReceiptSchedule(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): JournalReceiptSchedule[] {
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const receiptStep = scales.scaleStagger(RECEIPT_STAGGER_FRAMES);
  return input.receipts.map((receipt, receiptIndex) => {
    const leaveAt = RECEIPT_CUE + receiptIndex * receiptStep;
    return {
      receiptIndex,
      entryIndex: input.entries.findIndex(propEq("id", receipt.entryId)),
      leaveAt,
      isMountedInLoop: leaveAt <= 179,
    };
  });
}

function _getTabRises(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  receiptStep: number,
): number[] {
  return input.entries.map((entry) => {
    const receiptIndex = input.receipts.findIndex(propEq("entryId", entry.id));
    const closing =
      receiptIndex < 0
        ? 0
        : getMotionEasingProgressFromTheme({
            theme,
            kind: "entrance",
            frame,
            startFrame: REGISTER_CUE + receiptIndex * receiptStep,
            authoredFrames: theme.semantic.motion.whip,
          });
    return 28 * (1 - closing);
  });
}

function _getReceiptPoses(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  schedule: readonly JournalReceiptSchedule[],
  frame: number,
): Array<{ mounted: boolean; x: number; y: number }> {
  const pocketX = input.foldDirection === "horizontal" ? 800 : 690;
  return schedule.map((item) => {
    const target = _getReceiptTarget(item.entryIndex, input.foldDirection);
    const travel = _getUnscaledProgress(
      theme,
      "travel",
      frame,
      item.leaveAt,
      REGISTER_CUE - RECEIPT_CUE,
    );
    const startY = 280 + item.receiptIndex * 12;
    return {
      mounted: frame >= item.leaveAt,
      x: pocketX + (target.x - pocketX) * travel,
      y: startY + (target.y - startY) * travel,
    };
  });
}

/** Samples tab origins, fold rises, and mounted receipts across 180 frames. */
export function getJournalTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  schedule: readonly JournalReceiptSchedule[],
): JournalFramePose[] {
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const receiptStep = scales.scaleStagger(RECEIPT_STAGGER_FRAMES);
  return LOOP_FRAMES.map((frame) => {
    const opening = _getUnscaledProgress(
      theme,
      "entrance",
      frame,
      OPEN_CUE,
      LABELS_CUE - OPEN_CUE,
    );
    return {
      frame,
      tabOrigins: input.entries.map((_entry, index) => {
        return _getTabOrigin(index, opening, input.foldDirection);
      }),
      tabRises: _getTabRises(input, theme, frame, receiptStep),
      receipts: _getReceiptPoses(input, theme, schedule, frame),
    };
  });
}
