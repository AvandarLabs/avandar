import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { COORDINATION_STAGE } from "./coordinationStage";
import {
  readCoordinationFrame,
  type CoordinationFrame,
} from "./readCoordinationFrame";
import type { Input } from "../CommunityCoordinationTable.schema";

/** One quarter frame of the action, drawn and read back. */
export type DrawnAction = CoordinationFrame & { frame: number; markup: string };

/** From the first gesture to the frame on which everything rests. */
const ACTION = getQuarterFrames({ from: 28, to: 116 });

/** The action of each input in Classic, which several tests look at. */
const drawnActions = new Map<Input, DrawnAction[]>();

/** Draws every quarter frame of the action, once for each input in Classic. */
export function drawAction(input: Input, themeName?: string): DrawnAction[] {
  const known = themeName ? undefined : drawnActions.get(input);
  if (known) {
    return known;
  }
  const drawn = ACTION.map((frame) => {
    const markup = COORDINATION_STAGE.draw({ input, frame, themeName });
    return { frame, markup, ...readCoordinationFrame(markup) };
  });
  if (!themeName) {
    drawnActions.set(input, drawn);
  }
  return drawn;
}
