import { AquiferCheckedLabel } from "../AquiferCheckedLabel";
import { AquiferOwnershipKey } from "../AquiferOwnershipKey";
import type { ReactNode } from "react";

type Props = {
  owner: string;
  number: number | undefined;
  index: number;
};

/** Renders the budget term with authored geometry. */
export function AquiferBudgetTerm({
  owner,
  number,
  index,
}: Readonly<Props>): ReactNode {
  return (
    <g key={owner} data-budget-term={owner}>
      {number ? (
        <AquiferOwnershipKey
          number={number}
          x={42 + (index % 4) * 232}
          y={484 + Math.floor(index / 4) * 75}
          slotId={`budget.${owner}.key`}
        />
      ) : undefined}
      <AquiferCheckedLabel slotId={`budget.${owner}.label`} />
      <AquiferCheckedLabel slotId={`budget.${owner}.value`} />
    </g>
  );
}
