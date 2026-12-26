import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import { getPacedProgress } from "../../primitives/CueFadeIn/getPacedProgress";
import { KEY_CUES } from "./lockCues.constants";
import { LOCK_GRID } from "./lockLayout.constants";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./OrderedLockAcquisition.schema";

/** A key's place and the operation that has it, or none while it lies. */
type LockState = { x: number; y: number; owner: string };

/** The height of a key on its tray. */
const TRAY_Y = 100;
/** From the upper edge of a strip to a key beside it. */
const BESIDE_STRIP = 55;
/** From the left edge of a column to its key, right of every tile. */
const BESIDE_TILE = 220;

/**
 * Where one key is and who has it. It is on its tray, on its way, or held by
 * one operation, and the second operation's turn comes after both are back.
 */
export function getLockStateFromFrame({
  frame,
  input: { operations, firstOperationId },
  resourceIndex,
  motion,
}: Readonly<{
  frame: number;
  input: Input;
  resourceIndex: number;
  motion: VideoMotion;
}>): LockState {
  const firstIndex = operations.findIndex(propEq("id", firstOperationId));
  const cues = KEY_CUES[resourceIndex];
  const turns = [
    { operationIndex: firstIndex, ...cues.first },
    { operationIndex: 1 - firstIndex, ...cues.second },
  ].map(({ operationIndex, take, give }) => {
    return {
      operationIndex,
      reach:
        getPacedProgress({ frame, motion, move: take }) -
        getPacedProgress({ frame, motion, move: give }),
    };
  });
  const turn = turns.find(({ reach }) => {
    return reach > 0;
  });
  const x = LOCK_GRID.left + resourceIndex * LOCK_GRID.column + BESIDE_TILE;
  if (!turn) {
    return { x, y: TRAY_Y, owner: "" };
  }
  const { operationIndex, reach } = turn;
  const heldY = LOCK_GRID.top + operationIndex * LOCK_GRID.row + BESIDE_STRIP;
  return {
    x,
    y: Motion.mix({ t: reach, from: TRAY_Y, to: heldY }),
    owner: operations[operationIndex].id,
  };
}
