import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import { getPacedProgress } from "../../primitives/CueFadeIn/getPacedProgress";
import { LOCK_CUES } from "./lockCues.constants";
import { LOCK_GRID } from "./lockLayout.constants";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./OrderedLockAcquisition.schema";

/** The lane between the strips, in which one tile passes the other. */
const LANE_Y = LOCK_GRID.top + LOCK_GRID.row / 2;

type GetRequestPoseFromFrameOptions = {
  frame: number;
  input: Input;
  operationIndex: number;
  requestIndex: number;
  motion: VideoMotion;
};

/**
 * The upper left corner of one requested tile. A strip that asks in the common
 * order stands still. In the other one the later tile leaves its row for the
 * lane between the strips, both change columns, and it joins the row again.
 */
export function getRequestPoseFromFrame({
  frame,
  input: { resources, operations },
  operationIndex,
  requestIndex,
  motion,
}: Readonly<GetRequestPoseFromFrameOptions>): {
  x: number;
  y: number;
  resourceIndex: number;
} {
  const { left, column, top, row } = LOCK_GRID;
  const resourceId = operations[operationIndex].requestedIds[requestIndex];
  const resourceIndex = resources.findIndex(propEq("id", resourceId));
  const rowY = top + operationIndex * row;
  const isLifted = resourceIndex !== requestIndex && requestIndex === 1;
  const lift = isLifted
    ? getPacedProgress({ frame, motion, move: LOCK_CUES.lift }) -
      getPacedProgress({ frame, motion, move: LOCK_CUES.land })
    : 0;
  return {
    resourceIndex,
    x: Motion.mix({
      t: getPacedProgress({ frame, motion, move: LOCK_CUES.cross }),
      from: left + requestIndex * column,
      to: left + resourceIndex * column,
    }),
    y: Motion.mix({ t: lift, from: rowY, to: LANE_Y }),
  };
}
