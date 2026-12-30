import { HEADING_COLUMNS, LETTER_REACH } from "./ballotCopy.constants";
import { getLineHeightInRoom } from "./getLineHeightInRoom";
import { getNumTextLines } from "./getNumTextLines";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../ResidentBudgetBallots.schema";

/** The count's own heading and unit end above the first waiting paper. */
const TALLY_BLOCK = { top: 98, bottom: 190, gap: 4 } as const;

/** First baselines of the two headings over the lanes. */
export type TallyHeadingLayout = {
  tallyY: number;
  unitY: number;
  lineHeight: number;
};

/**
 * Stacks the count's heading and its unit on the bottom of their block, so
 * both stay next to the lanes however many lines they take.
 */
export function getTallyHeadingLayout({
  labels,
  role,
}: Readonly<{
  labels: Pick<Input["labels"], "tally" | "unit">;
  role: ResolvedTypeStyle;
}>): TallyHeadingLayout {
  const { tally, unit } = HEADING_COLUMNS;
  const tallyGaps =
    (getNumTextLines({ ...tally, text: labels.tally, role }) - 1) *
    tally.fontSize;
  const unitGaps =
    (getNumTextLines({ ...unit, text: labels.unit, role }) - 1) * unit.fontSize;
  const { above, below } = LETTER_REACH;
  // From the last line of the heading to the first line of the unit.
  const step = below * tally.fontSize + TALLY_BLOCK.gap + above * unit.fontSize;
  const lastY = TALLY_BLOCK.bottom - below * unit.fontSize;
  const firstY = TALLY_BLOCK.top + above * tally.fontSize;
  const lineHeight = getLineHeightInRoom({
    lineHeight: role.lineHeight,
    gaps: tallyGaps + unitGaps,
    room: lastY - firstY - step,
  });
  const unitY = lastY - unitGaps * lineHeight;
  return { unitY, tallyY: unitY - step - tallyGaps * lineHeight, lineHeight };
}
