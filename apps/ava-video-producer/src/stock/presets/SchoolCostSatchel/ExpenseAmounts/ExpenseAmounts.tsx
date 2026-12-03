import { SatchelCheckedLabel } from "../SatchelCheckedLabel";
import { useExpenseAmountsPresentation } from "./useExpenseAmountsPresentation";
import type { Input } from "../SchoolCostSatchel.schema.ts";
import type { ReactNode } from "react";

type Props = {
  expense: Input["expenses"][number];
  originalIndex: number;
  targetX: number;
  total: number;
  accent: string;
  showShares: boolean;
};
/** Draws the scene's ExpenseAmounts group with fixed authored geometry. */
export function ExpenseAmounts(props: Readonly<Props>): ReactNode {
  const presentation = useExpenseAmountsPresentation(props);

  return (
    <>
      <g>
        <SatchelCheckedLabel slotId={`expenses.${props.originalIndex}.label`} />
        <SatchelCheckedLabel
          slotId={`expenses.${props.originalIndex}.amount`}
        />
        {props.showShares ? (
          <g>
            <rect
              x={props.targetX - 44}
              y={453}
              width={88}
              height={6}
              fill={presentation.tokens.color.line}
            />
            <rect
              data-share-id={props.expense.id}
              x={props.targetX - 44}
              y={453}
              width={(88 * props.expense.amount) / props.total}
              height={6}
              fill={props.accent}
            />
            <SatchelCheckedLabel
              slotId={`expenses.${props.originalIndex}.share`}
            />
          </g>
        ) : undefined}
      </g>
    </>
  );
}
