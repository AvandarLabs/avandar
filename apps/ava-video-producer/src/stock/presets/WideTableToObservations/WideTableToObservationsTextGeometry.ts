import { isNonNullish, propEq } from "@avandar/utils";
import { makeVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionScalesFromTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./WideTableToObservations.schema";

/** Stock preset identity for Wide Table To Observations text slots. */
export const WIDE_TABLE_ITEM = "wide-table-to-observations";

/** Unscaled default SVG half-stroke of `StripCard`. */
export const WIDE_UNIT_HALF_STROKE = 0.5;

/** Pose and visibility state of one measurement strip at one frame. */
export type WideStripPose = {
  subjectIndex: number;
  measureIndex: number;
  sourceIndex: number;
  outputIndex: number;
  isOmitted: boolean;
  progress: number;
  x: number;
  y: number;
  width: number;
  visible: boolean;
  measureLabelsVisible: boolean;
};

/** Visibility and strip coordinates at one loop frame. */
export type WideTableFramePose = {
  frame: number;
  rootVisible: boolean;
  sourceGuidesVisible: boolean;
  ledgerHeadingsVisible: boolean;
  strips: readonly WideStripPose[];
};

type WideDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
  motionKinds: ReadonlyArray<"travel" | "reveal">;
};

type WideSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type StripPoseOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  frame: number;
  rootVisible: boolean;
  staggerList: number;
  revealAuthoredFrames: number;
  orderedValues: ReadonlyArray<number | undefined>;
  subjectIndex: number;
  measureIndex: number;
};

type StripVisibilityState = {
  visible: boolean;
  measureLabelsVisible: boolean;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mixValue(progress: number, from: number, to: number): number {
  return from + (to - from) * progress;
}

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

function _getOrderedValues(input: Readonly<Input>): Array<number | undefined> {
  return input.measures.flatMap((measure) => {
    return input.subjects.map((subject) => {
      const cell = subject.values.find(propEq("measureId", measure.id));
      if (!cell) {
        throw new Error(`Missing subject measurement: ${measure.id}`);
      }
      return cell.value ?? undefined;
    });
  });
}

function _getStripVisibility(
  options: Readonly<StripPoseOptions>,
  startOffset: number,
  isOmitted: boolean,
  progress: number,
): StripVisibilityState {
  const { theme, frame, rootVisible, revealAuthoredFrames } = options;
  const stripReveal = _getProgress(
    theme,
    "reveal",
    frame,
    13 + startOffset,
    revealAuthoredFrames,
  );
  const omitFade = isOmitted
    ? 1 - _getProgress(theme, "reveal", frame, 100, 10)
    : 1;
  const visible = rootVisible && stripReveal * omitFade > 0;
  const labelReveal = _getProgress(
    theme,
    "reveal",
    progress,
    0.92,
    0.08 * theme.semantic.motion.tempo,
  );
  return { visible, measureLabelsVisible: visible && labelReveal > 0 };
}

function _createStripPose(options: Readonly<StripPoseOptions>): WideStripPose {
  const {
    input,
    theme,
    frame,
    staggerList,
    orderedValues,
    subjectIndex,
    measureIndex,
  } = options;
  const sourceIndex = measureIndex * 2 + subjectIndex;
  const isOmitted =
    orderedValues[sourceIndex] === undefined &&
    input.missingPolicy === "omit-with-ledger";
  const outputIndex =
    input.missingPolicy === "retain-missing-row"
      ? sourceIndex
      : orderedValues.slice(0, sourceIndex).filter(isNonNullish).length;
  const startOffset = sourceIndex * staggerList;
  const yProgress = _getProgress(theme, "travel", frame, 51 + startOffset, 24);
  const progress = _getProgress(theme, "travel", frame, 81 + startOffset, 23);
  return {
    subjectIndex,
    measureIndex,
    sourceIndex,
    outputIndex,
    isOmitted,
    progress,
    x: _mixValue(progress, 350 + measureIndex * 280, 52),
    y: _mixValue(
      yProgress,
      210 + subjectIndex * 112,
      isOmitted ? 530 : 170 + outputIndex * 88,
    ),
    width: _mixValue(progress, 264, 856),
    ..._getStripVisibility(options, startOffset, isOmitted, progress),
  };
}

/** Counts missing measurement cells omitted by the active policy. */
export function countWideTableOmittedCells(input: Readonly<Input>): number {
  return input.missingPolicy === "omit-with-ledger"
    ? input.subjects.reduce((total, subject) => {
        return (
          total +
          subject.values.filter(({ value }) => {
            return !isNonNullish(value);
          }).length
        );
      }, 0)
    : 0;
}

/** Creates a non-text neighbor identity for wide-table geometry diagnostics. */
export function createWideTableNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: WIDE_TABLE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box or uncertified travel/reveal easing diagnostics. */
export function getWideTableSlotDiagnostic(
  options: Readonly<WideDiagnosticOptions>,
): WideSlotDiagnostic | undefined {
  const { theme, boxNeighbor, motionNeighbor, motionKinds } = options;
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Samples exact visibility and strip poses across all 180 loop frames. */
export function getWideTableTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WideTableFramePose[] {
  const { motion } = theme.semantic;
  const scales = makeVideoMotionScalesFromTokens(motion);
  const staggerList = scales.scaleStagger(motion.stagger.list);
  const revealAuthoredFrames = motion.reveal.duration ?? motion.panel;
  const orderedValues = _getOrderedValues(input);
  return LOOP_FRAMES.map((frame) => {
    const rootVisible =
      _getProgress(theme, "reveal", frame, 0, revealAuthoredFrames) > 0;
    const sourceGuidesVisible =
      rootVisible && 1 - _getProgress(theme, "reveal", frame, 51, 53) > 0;
    const ledgerHeadingsVisible =
      rootVisible && _getProgress(theme, "reveal", frame, 111, 10) > 0;
    const strips = input.measures.flatMap((_measure, measureIndex) => {
      return input.subjects.map((_subject, subjectIndex) => {
        return _createStripPose({
          input,
          theme,
          frame,
          rootVisible,
          staggerList,
          revealAuthoredFrames,
          orderedValues,
          subjectIndex,
          measureIndex,
        });
      });
    });
    return {
      frame,
      rootVisible,
      sourceGuidesVisible,
      ledgerHeadingsVisible,
      strips,
    };
  });
}
