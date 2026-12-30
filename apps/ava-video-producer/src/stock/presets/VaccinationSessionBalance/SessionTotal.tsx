import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { SessionTotalValue } from "./SessionTotalValue";
import { useTotalLayout } from "./useTotalLayout";
import type { Input } from "./VaccinationSessionBalance.schema";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof SessionTotalValue>,
  "slotId" | "field" | "x" | "value"
> & {
  copyField: Extract<keyof Input["copy"], "unit" | "people">;
  caption: string;
  /** Space the value takes before its caption, unless it needs more. */
  valueRoom: number;
  /** Where the caption's space ends. */
  right: number;
};

/** Values and captions share one baseline below every region. */
const BASELINE = 563;
/**
 * One total with its caption beside it, which moves along when the theme
 * sets a wider value. `SessionTotals` draws one for the units and one for
 * the people.
 */
export function SessionTotal({
  copyField,
  caption,
  valueRoom,
  right,
  ...value
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const { fontSize, captionSlot } = useTotalLayout({
    value: value.value,
    caption,
    x: value.x,
    baseline: BASELINE,
    valueRoom,
    right,
    copyField,
  });
  return (
    <>
      <SessionTotalValue {...value} y={BASELINE} fontSize={fontSize} />
      <PaintedFitText
        fitted={measureSlotForPaint({ collector, slot: captionSlot })}
      />
    </>
  );
}
