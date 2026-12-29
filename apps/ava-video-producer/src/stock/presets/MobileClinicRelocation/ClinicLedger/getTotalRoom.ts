import { LETTER_RISE } from "../ClinicText/clinicText.constants";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { LabelRoom } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";

/** The fields of the input that hold the words next to a total. */
export type TotalName = "people" | "booked" | "unbooked" | "slots" | "open";

type Options = {
  name: TotalName;
  label: string;
  /** The first baseline, which the words share with their figure. */
  y: number;
  /** Whether it is a part of the total above it, and so stands further in. */
  isPart: boolean;
  fontSize: FitTextSize;
};

/** The size of a total's words in Classic. */
export const TOTAL_WORDS_SIZE = 12;
/** Where the words start, past their own figure and the one under it. */
const LEFT = { total: 100, part: 106 };
const RIGHT = 480;
/** The room under the first baseline, over the letters of the next words. */
const DEPTH = 35;

/** The room for the words of a total, right of its figure. */
export function getTotalRoom({
  name,
  label,
  y,
  isPart,
  fontSize,
}: Readonly<Options>): LabelRoom {
  const x = isPart ? LEFT.part : LEFT.total;
  const growth = LETTER_RISE * (fontSize - TOTAL_WORDS_SIZE);
  return {
    ...{ x, y, fontSize, text: label },
    width: RIGHT - x,
    maxLines: 3,
    bottom: y + DEPTH - growth,
    fit: { slotId: `copy.${name}`, fieldPath: ["copy", name] },
  };
}
