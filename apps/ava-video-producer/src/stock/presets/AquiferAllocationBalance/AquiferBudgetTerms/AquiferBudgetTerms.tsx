import { AquiferBudgetTerm } from "../AquiferBudgetTerm/AquiferBudgetTerm";
import type { AquiferBudgetTermData } from "../AquiferBudget";
import type { ReactNode } from "react";

type Props = { terms: AquiferBudgetTermData[] };

/** Renders the terms layer with authored geometry. */
export function AquiferBudgetTerms({ terms }: Readonly<Props>): ReactNode {
  return (
    <>
      {terms.map((term, index) => {
        return <AquiferBudgetTerm key={term.owner} {...term} index={index} />;
      })}
    </>
  );
}
