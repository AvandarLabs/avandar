import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import {
  getRoomyLabelSlot,
  type LabelRoom,
} from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { getRuleText } from "./getRuleText";
import { HEADINGS, RULE_SIDE, TURN } from "./rehearsalLayout.constants";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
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
/** The way down of the coupling furthest left, of a fourth output. */
const LAST_TURN_X = TURN.x - 3 * TURN.step;
/** From the last baseline of those numbers to a rule under them. */
const LONG_RULE_STEP = 16;
/** The type and column of a heading. */
export const NAME = {
  /** The width it breaks at. */
  width: HEADINGS.width,
  /** Larger than what is said about it. */
  fontSize: 14,
  /** The longest name takes three lines. */
  maxLines: 3,
} as const;
/** The room of a heading, from its ruler's height. */
export const NAME_ROOM = {
  /** The first baseline: a heading starts over the ruler. */
  y: -14,
  /** Where its room ends, in its own row. */
  bottom: 25.4,
};
/** From a heading's last baseline to its rule. */
const RULE_STEP = 17;
/** The first baseline under an output's own coupling, from its ruler. */
const UNDER_COUPLING = 15;
/** A rule up to this wide ends before the rulers. */
const SHORT_RULE_WIDTH = 304;
/** The width of the stage a longer rule may take. */
const LONG_RULE_WIDTH = 864;

/** A label to measure, and where its room ends under its first baseline. */
type Label = Pick<LabelRoom, "text" | "width" | "fontSize" | "maxLines"> & {
  role: ResolvedTypeStyle;
  room?: number;
};

/**
 * A label as `LabelInRoom` draws it, in the room under a ruler unless given.
 * Undefined if its column is too narrow.
 */
function _getLayoutFromLabel({
  role,
  room = END_ROOM.bottom - END_ROOM.y,
  ...label
}: Readonly<Label>): StockTextLayout | undefined {
  // Anywhere on the stage does, since only the distance counts.
  const y = 300;
  const bottom = y + room;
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
  return measured.ok ? measured.value : undefined;
}

/** How far a label's last baseline is under its first one, or 0 unfitted. */
export function getRiseFromLabel(label: Readonly<Label>): number {
  const layout = _getLayoutFromLabel(label);
  return layout ? getLastBaselineRise(layout) : 0;
}

/** Where a rule stands. */
export type RulePlace = {
  /** From its ruler down to its baseline. */
  dy: number;
  /** How wide it is painted. */
  width: number;
  /** The width it is set in. */
  columnWidth: number;
};

type Options = {
  output: Input["outputs"][number];
  source: Input["source"];
  role: ResolvedTypeStyle;
};

/** Under the numbers of the ruler, for a rule that runs on below them. */
function _getLongRuleDy({
  output: { min, max },
  role,
}: Readonly<Options>): number {
  const rises = [min, max].map((end) => {
    return getRiseFromLabel({ role, text: String(end), ...END_LABEL });
  });
  return END_ROOM.y + Math.max(...rises) + LONG_RULE_STEP;
}

/** Under the heading, and clear of the output's own coupling. */
function _getShortRuleDy({
  output: { label },
  role,
  width,
}: Readonly<Options & { width: number }>): number {
  const room = NAME_ROOM.bottom - NAME_ROOM.y;
  const rise = getRiseFromLabel({ role, text: label, ...NAME, room });
  const dy = NAME_ROOM.y + rise + RULE_STEP;
  const reachesCouplings = HEADINGS.x + width + RULE_SIDE > LAST_TURN_X;
  return reachesCouplings ? Math.max(dy, UNDER_COUPLING) : dy;
}

/**
 * The place of an output's rule: right under its heading, or under its whole
 * ruler if it is too long to end left of it.
 */
export function getRulePlaceFromOutput(options: Readonly<Options>): RulePlace {
  const { output, source, role } = options;
  const rule = { role, text: getRuleText({ output, source }), ...RULE };
  const [short, long] = [SHORT_RULE_WIDTH, LONG_RULE_WIDTH].map((width) => {
    return _getLayoutFromLabel({ ...rule, width });
  });
  if (short) {
    const width = getPaintedWidthFromLayout(short);
    const dy = _getShortRuleDy({ ...options, width });
    return { dy, width, columnWidth: SHORT_RULE_WIDTH };
  }
  return {
    dy: _getLongRuleDy(options),
    width: long ? getPaintedWidthFromLayout(long) : LONG_RULE_WIDTH,
    columnWidth: LONG_RULE_WIDTH,
  };
}
