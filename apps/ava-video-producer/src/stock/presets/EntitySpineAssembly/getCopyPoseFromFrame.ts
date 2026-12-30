import { Motion } from "../../../motion";
import { getPacedProgress } from "../../primitives/CueFadeIn/getPacedProgress";
import { SPINE_CUES } from "./spineCues.constants";
import {
  SPINE_CHIPS,
  SPINE_RECORDS,
  SPINE_ROWS,
} from "./spineLayout.constants";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { SpineGroup } from "./getSpineGroupsFromInput";

/** The least room between the lowest copy and the lower edge of its row. */
const MARGIN = 2;

/** The middle of the closed-up copies of a row: its sum's, if all fit there. */
function _getCloseMiddle(numCopies: number): number {
  const { closePitch, copyHeight } = SPINE_CHIPS;
  const reach = ((numCopies - 1) * closePitch + copyHeight) / 2;
  return Math.min(SPINE_ROWS.track, SPINE_ROWS.height - MARGIN - reach);
}

type GetCopyMiddleFromFrameOptions = {
  frame: number;
  motion: VideoMotion;
  group: SpineGroup;
  /** Its place among the copies of its row. */
  rank: number;
  /** Whether it comes from a record or shows up right in its row. */
  hasSource: boolean;
};

type GetCopyPoseFromFrameOptions = {
  frame: number;
  motion: VideoMotion;
  group: SpineGroup;
  /** Its place among the copies of its row. */
  rank: number;
  /** Whether it comes from a record or shows up right at its row. */
  hasSource: boolean;
  /** Its left edge at its row. */
  atRow: number;
};

/**
 * Where one copy is: its left edge, and the height of its middle. It comes out
 * level with its record, goes to its place at its row, and closes up with the
 * other copies there. All copies move at once and keep their order, so that
 * none meets another.
 */
export function getCopyPoseFromFrame({
  frame,
  motion,
  group: { records, rowIndex },
  rank,
  hasSource,
  atRow,
}: Readonly<GetCopyPoseFromFrameOptions>): { x: number; middle: number } {
  const { closePitch, left, middle, pitch } = SPINE_CHIPS;
  const { height, pitch: recordPitch, top } = SPINE_RECORDS;
  const rowTop = SPINE_ROWS.top + rowIndex * SPINE_ROWS.pitch;
  const fromMiddle = rank - (records.length - 1) / 2;
  const slot = rowTop + middle + fromMiddle * pitch;
  const closed = rowTop + _getCloseMiddle(records.length);
  const brought = hasSource
    ? getPacedProgress({ frame, motion, move: SPINE_CUES.bring })
    : 1;
  const gathered = getPacedProgress({ frame, motion, move: SPINE_CUES.gather });
  const beside = top + records[rank].order * recordPitch + height / 2;
  return {
    x: Motion.mix({ t: brought, from: left, to: atRow }),
    middle:
      gathered > 0
        ? Motion.mix({
            t: gathered,
            from: slot,
            to: closed + fromMiddle * closePitch,
          })
        : Motion.mix({ t: brought, from: beside, to: slot }),
  };
}
