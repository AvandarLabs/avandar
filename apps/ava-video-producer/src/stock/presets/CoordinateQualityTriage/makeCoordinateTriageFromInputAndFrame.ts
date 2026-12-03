import { Motion } from "../../../motion";
import {
  getCoordinateTriageGeometryFromInput,
  getCoordinateTriageSourcePositionFromIndex,
  type CoordinateTriageGeometry,
} from "./getCoordinateTriageGeometryFromInput";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./CoordinateQualityTriage.schema";
/** Inputs for makeCoordinateTriageFromInputAndFrame. */
type MakeCoordinateTriageFromInputAndFrameArguments = {
  input: Input;
  frame: number;
  motion: Pick<VideoMotion, "ramp" | "scale" | "travel">;
};

type Reason = CoordinateTriageGeometry["reason"];
const TRIAGE_AT = 51;
const TRIAGE_STEP = 3;
const TRIAGE_FRAMES = 39;
/** Data for TriagedRow. */
type TriagedRowResult = {
  index: number;
  reason: Reason;
  representativeIndex: number;
  /** The frame the row's token reaches its target. */
  arrivedAt: number;
  targetX: number;
  targetY: number;
  x: number;
  y: number;
};
type TriagedRow = Input["rows"][number] & TriagedRowResult;
/**
 * Keeps each literal coordinate pair and its deterministic tray or map pose.
 */
function _createTriagedRowFromFrame({
  input,
  row,
  index,
  frame,
  motion,
}: Readonly<CreateTriagedRowFromFrameOptions>): TriagedRow {
  const { reason, targetX, targetY, representativeIndex } =
    getCoordinateTriageGeometryFromInput({ input, row, index });
  const source = getCoordinateTriageSourcePositionFromIndex(index);
  const departedAt = TRIAGE_AT + index * TRIAGE_STEP;
  const progress = motion.ramp(
    frame,
    departedAt,
    motion.scale(TRIAGE_FRAMES),
    motion.travel.easing,
  );
  return {
    ...row,
    index,
    reason,
    representativeIndex,
    arrivedAt: departedAt + motion.scale(TRIAGE_FRAMES),
    targetX,
    targetY,
    x: Motion.mix({ t: progress, from: source.x, to: targetX }),
    y: Motion.mix({ t: progress, from: source.y, to: targetY }),
  };
}

/**
 * Classify literal pairs without coercion and preserve every source identity.
 */
export function makeCoordinateTriageFromInputAndFrame({
  input,
  frame,
  motion,
}: Readonly<MakeCoordinateTriageFromInputAndFrameArguments>): {
  rows: TriagedRow[];
  counts: Array<{
    reason: Reason;
    count: number;
  }>;
} {
  const rows = input.rows.map((row, index) => {
    return _createTriagedRowFromFrame({
      input,
      row,
      index,
      frame,
      motion,
    });
  });
  const counts = (["plotted", "missing", "nonNumeric", "range"] as const).map(
    (reason) => {
      return {
        reason,
        count: rows.filter((row) => {
          return row.reason === reason && frame >= row.arrivedAt;
        }).length,
      };
    },
  );
  return { rows, counts };
}

type CreateTriagedRowFromFrameOptions = {
  input: Input;
  row: Input["rows"][number];
  index: number;
  frame: number;
  motion: Pick<VideoMotion, "ramp" | "scale" | "travel">;
};
