import { LEAST_LINE_HEIGHT } from "../../primitives/LabelInRoom/getLeastBottomFromLayout";
import { LETTER_RISE } from "./ClinicText/clinicText.constants";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { LabelRoom } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { NamePlace } from "./getSitePlacesFromSites";

/** The size of a site's name in Classic. */
export const SITE_NAME_SIZE = 12;
/** From the last baseline of a name over its pin to the clinic's awning. */
const DEPTH = 8;

/**
 * The room for the name of a site. A name under its pin starts right under the
 * clinic, and one over it leaves room for as many lines as it may take.
 */
export function getSiteNameRoom({
  label,
  index,
  place: { baseline, isAbove, left, right, maxLines, foot },
  fontSize,
}: Readonly<{
  label: string;
  /** The site's position in the input. */
  index: number;
  place: NamePlace;
  fontSize: FitTextSize;
}>): LabelRoom {
  const y = isAbove
    ? baseline - (maxLines - 1) * LEAST_LINE_HEIGHT * fontSize
    : baseline + LETTER_RISE * (fontSize - SITE_NAME_SIZE);
  return {
    ...{ text: label, fontSize, maxLines, y },
    x: (left + right) / 2,
    width: right - left,
    anchor: "middle",
    bottom: isAbove ? baseline + DEPTH : foot,
    fit: {
      slotId: `sites.${index}.label`,
      fieldPath: ["sites", index, "label"],
    },
  };
}
