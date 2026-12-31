import { CaseTypeCard } from "@/views/OntologyDesignerApp/CaseTypeHome/CaseTypeCard";
import css from "@/views/OntologyDesignerApp/CaseTypeHome/CaseTypeHome.module.css";
import { NewCaseTypeCard } from "@/views/OntologyDesignerApp/CaseTypeHome/NewCaseTypeCard";
import type { CaseTypeHomeItem } from "@/views/OntologyDesignerApp/CaseTypeHome/CaseTypeHome";
import type { ReactNode } from "react";

type Props = {
  caseTypes: readonly CaseTypeHomeItem[];
  onCreate: (() => void) | undefined;
  isCreateDisabled: boolean;
  onOpenCaseType: (caseType: CaseTypeHomeItem) => void;
  onDeleteCaseType: ((caseType: CaseTypeHomeItem) => void) | undefined;
};

/** The grid of case types, with the card that starts a new one. */
export function CaseTypeGrid({
  caseTypes,
  onCreate,
  isCreateDisabled,
  onOpenCaseType,
  onDeleteCaseType,
}: Readonly<Props>): ReactNode {
  return (
    <div className={css.grid}>
      {caseTypes.map((caseType) => {
        return (
          <CaseTypeCard
            key={caseType.id}
            caseType={caseType}
            onOpen={() => {
              onOpenCaseType(caseType);
            }}
            onDelete={
              onDeleteCaseType
                ? () => {
                    onDeleteCaseType(caseType);
                  }
                : undefined
            }
          />
        );
      })}
      {onCreate ? (
        <NewCaseTypeCard onCreate={onCreate} isDisabled={isCreateDisabled} />
      ) : null}
    </div>
  );
}
