import { FitText } from "../../../primitives/FitText/FitText";
import { AquiferOwnershipKey } from "../AquiferOwnershipKey";
import type { AquiferBudgetTermData } from "../AquiferBudget";
import type { ReactNode } from "react";

type Props = AquiferBudgetTermData & { index: number };

/** Renders the budget term with authored geometry. */
export function AquiferBudgetTerm(props: Readonly<Props>): ReactNode {
  const { owner, number, index, label, labelField, value, valuePath } = props;
  const columnX = (index % 4) * 232;
  const rowOffset = Math.floor(index / 4) * 75;
  const labelPath = ["copy", labelField];

  return (
    <g key={owner} data-budget-term={owner}>
      {number ? (
        <AquiferOwnershipKey
          number={number}
          slotId={`budget.${owner}.key`}
          fieldPath={labelPath}
          x={42 + columnX}
          y={484 + rowOffset}
        />
      ) : undefined}
      <FitText
        text={label}
        fit={{ slotId: `budget.${owner}.label`, fieldPath: labelPath }}
        x={32 + columnX}
        y={435 + rowOffset}
        width={210}
        fontSize={12}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
      <FitText
        text={String(value)}
        fit={{ slotId: `budget.${owner}.value`, fieldPath: valuePath }}
        x={(number ? 64 : 32) + columnX}
        y={488 + rowOffset}
        width={number ? 178 : 210}
        fontSize={12}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
