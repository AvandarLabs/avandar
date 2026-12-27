import { SceneText } from "../SceneText";
import { ExpenseShare } from "./ExpenseShare";
import type { Input } from "../SchoolCostSatchel.schema.ts";
import type { useSchoolCostSatchelPresentation } from "../useSchoolCostSatchelPresentation";
import type { ReactNode } from "react";

type Presentation = ReturnType<typeof useSchoolCostSatchelPresentation>;

type Props = {
  expense: Input["expenses"][number];
  targetX: number;
  columnWidth: number;
  originalIndex: number;
  layout: Presentation["layout"];
  total: number;
  accent: string;
  showShares: boolean;
};
/** Draws one expense name, amount, and optional share under its object. */
export function ExpenseAmounts(props: Readonly<Props>): ReactNode {
  return (
    <>
      <g>
        <SceneText
          fit={{
            slotId: `expenses.${props.originalIndex}.label`,
            fieldPath: ["expenses", props.originalIndex, "label"],
          }}
          text={props.expense.label}
          anchor="middle"
          slot={[
            props.targetX,
            props.layout.nameBaseline,
            props.columnWidth,
            props.layout.nameFontSize,
            props.layout.nameMaxLines,
          ]}
        />
        <SceneText
          fit={{
            slotId: `expenses.${props.originalIndex}.amount`,
            fieldPath: ["expenses", props.originalIndex, "amount"],
          }}
          text={String(props.expense.amount)}
          anchor="middle"
          slot={[props.targetX, props.layout.amountBaseline, 90, 20, 1]}
        />
        {props.showShares ? <ExpenseShare {...props} /> : undefined}
      </g>
    </>
  );
}
