import { SceneText } from "../SceneText";
import { ExpenseShare } from "./ExpenseShare";
import type { Input } from "../SchoolCostSatchel.schema.ts";
import type { ReactNode } from "react";

type Props = {
  expense: Input["expenses"][number];
  targetX: number;
  originalIndex: number;
  total: number;
  accent: string;
  showShares: boolean;
};
/** Draws the scene's ExpenseAmounts group with fixed authored geometry. */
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
          slot={[props.targetX, 330, 100, 14, 5]}
        />
        <SceneText
          fit={{
            slotId: `expenses.${props.originalIndex}.amount`,
            fieldPath: ["expenses", props.originalIndex, "amount"],
          }}
          text={String(props.expense.amount)}
          anchor="middle"
          slot={[props.targetX, 435, 90, 20, 1]}
        />
        {props.showShares ? <ExpenseShare {...props} /> : undefined}
      </g>
    </>
  );
}
