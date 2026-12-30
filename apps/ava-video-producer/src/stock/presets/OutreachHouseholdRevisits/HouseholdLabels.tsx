import { FitText } from "../../primitives/FitText/FitText";
import { HouseholdOrdinal } from "./HouseholdOrdinal";
import type { Input } from "./OutreachHouseholdRevisits.schema";
import type { ReactNode } from "react";

type Props = {
  household: Input["households"][number];
  index: number;
  x: number;
  y: number;
  color: string;
  strokeWidth: number;
};

/** Paints the house ordinal and its separate list entry. */
export function HouseholdLabels({
  household,
  index,
  x,
  y,
  color,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <HouseholdOrdinal x={x} y={y} index={index} strokeWidth={strokeWidth} />
      <FitText
        fit={{
          slotId: `households.${index}.listIndex`,
          fieldPath: ["households", index, "id"],
        }}
        text={String(index + 1)}
        x={615}
        y={112 + index * 38}
        width={25}
        fontSize={12}
        maxLines={1}
        normalizeWhitespace
        color={color}
      />
      <FitText
        fit={{
          slotId: `households.${index}.label`,
          fieldPath: ["households", index, "label"],
        }}
        text={household.label}
        x={650}
        y={112 + index * 38}
        width={270}
        fontSize={12}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
    </>
  );
}
