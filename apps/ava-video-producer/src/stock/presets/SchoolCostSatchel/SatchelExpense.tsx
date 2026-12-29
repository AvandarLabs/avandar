import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ExpenseAmounts } from "./ExpenseAmounts/ExpenseAmounts";
import { ExpenseObject } from "./ExpenseObject";
import type { useSchoolCostSatchelPresentation } from "./useSchoolCostSatchelPresentation";
import type { ReactNode } from "react";

type Presentation = ReturnType<typeof useSchoolCostSatchelPresentation>;

type Props = {
  expense: Presentation["expenses"][number];
  originalIndex: number;
  layout: Presentation["layout"];
  total: number;
  frame: number;
  accent: string;
  showShares: boolean;
};
/** One unfolded physical object, its amount and its derived cost share. */
export function SatchelExpense({
  expense,
  originalIndex,
  layout,
  total,
  frame,
  accent,
  showShares,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const travel = motion.ramp(
    frame,
    expense.departAt,
    expense.landAt - expense.departAt,
    motion.travel.easing,
  );
  const x = Motion.mix({ t: travel, from: 285, to: expense.columnX });
  const y =
    Motion.mix({ t: travel, from: 263, to: 270 }) -
    Math.sin(travel * Math.PI) * 70;
  return (
    <g data-expense-id={expense.id} data-amount={expense.amount}>
      <g
        data-expense-object={expense.id}
        transform={`translate(${x} ${y})`}
        opacity={frame >= expense.departAt ? 1 : 0}
      >
        <ExpenseObject kind={expense.object} color={accent} />
      </g>
      {frame >= expense.landAt ? (
        <ExpenseAmounts
          expense={expense}
          originalIndex={originalIndex}
          targetX={expense.columnX}
          columnWidth={expense.columnWidth}
          layout={layout}
          total={total}
          accent={accent}
          showShares={showShares}
        />
      ) : undefined}
    </g>
  );
}
