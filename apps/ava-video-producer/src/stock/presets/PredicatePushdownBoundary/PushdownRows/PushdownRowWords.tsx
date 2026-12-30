import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { PushdownLiteral } from "../PushdownLiteral";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../PredicatePushdownBoundary.schema";
import type { ReactNode } from "react";

type Column = { x: number; width: number };
type Props = {
  row: Input["rows"][number];
  rowIndex: number;
  /** The part of the slot names that tells a row from its copy. */
  place: "sourceRows" | "transferRows";
  box: TextFitContainer;
  /** The columns, from the left edge of the stage. */
  columns: { key: Column; value: Column };
  fontSize: FitTextSize;
  color: string | undefined;
};

/** Half the height of capitals and digits, as a share of the type size. */
const HALF_CAPITAL = 0.36;

/** Key and value of a row on one baseline, in the middle of its box. */
export function PushdownRowWords({
  row,
  rowIndex,
  place,
  box,
  columns: { key, value },
  fontSize,
  color,
}: Readonly<Props>): ReactNode {
  const y = box.top + box.height / 2 + HALF_CAPITAL * fontSize;
  const slotId = `${place}.${rowIndex}`;
  const label = { y, fontSize, color };
  return (
    <>
      <PushdownLiteral
        {...{ ...label, ...key }}
        value={row.id}
        slotId={`${slotId}.id`}
        fieldPath={["rows", rowIndex, "id"]}
        container={box}
      />
      <LabelInRoom
        {...{ ...label, ...value }}
        text={String(row.value)}
        maxLines={1}
        bottom={box.top + box.height}
        fit={{
          slotId: `${slotId}.value`,
          fieldPath: ["rows", rowIndex, "value"],
          container: box,
        }}
      />
    </>
  );
}
