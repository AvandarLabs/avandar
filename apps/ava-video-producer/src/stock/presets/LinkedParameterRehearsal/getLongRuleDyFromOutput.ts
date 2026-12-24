import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import {
  getRoomyLabelSlot,
  type LabelRoom,
} from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { getRuleText } from "./getRuleText";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { Input } from "./LinkedParameterRehearsal.schema";

/** The type and column of a number at either end of a ruler. */
export const END_LABEL = {
  /** The room of one number, less than half of its ruler. */
  width: 128,
  /** Smaller than a heading. */
  fontSize: 12,
  /** A long number may break once. */
  maxLines: 2,
} as const;
/** The type of a rule. */
export const RULE = {
  /** Smaller than the heading it belongs to. */
  fontSize: 12,
  /** A rule never breaks. */
  maxLines: 1,
} as const;

/** The numbers under a ruler, from its own height. */
export const END_ROOM = {
  /** The first baseline. */
  y: 22,
  /** Where the room of the numbers ends. */
  bottom: 38,
};
/** From the last baseline of those numbers to a rule under them. */
const LONG_RULE_STEP = 16;
/** A rule ends before the rulers up to this width. */
export const SHORT_RULE_WIDTH = 304;

type Label = Pick<LabelRoom, "text" | "width" | "fontSize" | "maxLines"> & {
  role: ResolvedTypeStyle;
};

/**
 * How far a label's last baseline is under its first one, as `LabelInRoom`
 * draws it in the room under a ruler. Undefined if its column is too narrow.
 */
export function getRiseFromLabel({
  role,
  ...label
}: Readonly<Label>): number | undefined {
  // Anywhere on the stage does, since only the distance counts.
  const y = 300;
  const bottom = y + END_ROOM.bottom - END_ROOM.y;
  const slot = getSlotWithRoomForSpacing({
    bottom,
    slot: getRoomyLabelSlot({
      ...label,
      x: 40,
      y,
      bottom,
      role,
      item: "linked-parameter-rehearsal",
      fit: { slotId: "measure", fieldPath: [] },
    }),
  });
  const measured = getTextFitInsideOwnBounds({
    ...slot,
    role: getTypeStyleWithRoom({ slot, bottom }),
  });
  return measured.ok ? getLastBaselineRise(measured.value) : undefined;
}

/**
 * How far under its ruler an output's rule stands when it is too long to end
 * left of it. Undefined for a rule that goes right under its own heading.
 */
export function getLongRuleDyFromOutput({
  output,
  source,
  role,
}: Readonly<{
  output: Input["outputs"][number];
  source: Input["source"];
  role: ResolvedTypeStyle;
}>): number | undefined {
  const text = getRuleText({ output, source });
  const width = SHORT_RULE_WIDTH;
  if (getRiseFromLabel({ role, text, width, ...RULE }) !== undefined) {
    return undefined;
  }
  const rises = [output.min, output.max].map((end) => {
    return getRiseFromLabel({ role, text: String(end), ...END_LABEL }) ?? 0;
  });
  return END_ROOM.y + Math.max(...rises) + LONG_RULE_STEP;
}
