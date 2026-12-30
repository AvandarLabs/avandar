import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { ROSTER } from "./backfillPlaces.constants";
import { ReportChip } from "./ReportChip";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";

type Props = {
  id: string;
  label: string;
  /** The place of the report in the authored list. */
  index: number;
  /** The middle of the row. */
  y: number;
  fontSize: FitTextSize;
  /** Whether the report was picked up since the earlier snapshot. */
  isLit: boolean;
  accent: string;
};

/** From a baseline to the middle of its letters, as a share of the size. */
const LETTER_MIDDLE = 0.36;
/** A second line has no room, so letters set apart move closer instead. */
const ONE_LINE = 2;

/** The number and the name of one report. */
export function ReportRosterRow({
  id,
  label,
  index,
  y,
  fontSize,
  ...light
}: Readonly<Props>): ReactNode {
  const { keyX, labelX, labelWidth, pitch } = ROSTER;
  return (
    <g>
      <ReportChip
        {...{ ...light, y, x: keyX }}
        number={index + 1}
        mark={{ "data-record-row": id }}
        fit={{
          slotId: `records.${index}.index`,
          fieldPath: ["records", index],
        }}
      />
      <LabelInRoom
        {...{ text: label, x: labelX, width: labelWidth, fontSize }}
        y={y + LETTER_MIDDLE * fontSize}
        maxLines={ONE_LINE}
        bottom={y + pitch / 2}
        fit={{
          slotId: `records.${index}.label`,
          fieldPath: ["records", index, "label"],
        }}
      />
    </g>
  );
}
