import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import {
  FIELD_PADDING,
  NAME_BASELINE,
  NAME_BOTTOM,
  type Point,
} from "../ledgerLayout.constants";
import { roleMessages } from "../ProseMeasurementLedger.controls";
import { getTextWidth } from "../useFieldType";
import type { ProseSemanticRole } from "../ProseSemanticRoles";
import type { FieldType } from "../useFieldType";
import type { useCardFitHints } from "./useCardFitHints";
import type { ReactNode } from "react";

type Props = {
  role: ProseSemanticRole;
  /** The value. */
  text: string;
  /** The top left corner of the card at this moment. */
  box: Point;
  type: FieldType;
  fits: ReturnType<typeof useCardFitHints>;
};

/** What stays free under the values. */
const BOTTOM_GAP = 5;
/** A value takes no more lines than this. */
const MOST_LINES = 6;

/** The name of a field over the words it takes. */
export function CardWords({
  role,
  text,
  box: { x, y },
  type: { names, number, words, baseline, height },
  fits,
}: Readonly<Props>): ReactNode {
  const label = {
    ...{ x: x + FIELD_PADDING, width: getTextWidth(role) },
    card: "copy",
  } as const;
  const fontSize = role === "value" ? number : words;
  return (
    <>
      <RoomyLabel
        {...label}
        text={roleMessages[role].message}
        y={y + NAME_BASELINE}
        maxLines={1}
        bottom={y + NAME_BOTTOM}
        type={names}
        fit={fits.name}
      />
      <RoomyLabel
        {...{ ...label, text }}
        y={y + baseline}
        maxLines={MOST_LINES}
        bottom={y + height - BOTTOM_GAP}
        type={{ fontSize, drop: 0 }}
        fit={fits.value}
      />
    </>
  );
}
