import { useLingui } from "@lingui/react/macro";
import css from "@/views/OntologyDesignerApp/ConceptMetaView/CaseTypeStatusList/CaseTypeStatusList.module.css";
import { CaseTypeStatusListRow } from "@/views/OntologyDesignerApp/ConceptMetaView/CaseTypeStatusList/CaseTypeStatusListRow";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import type { ReactNode } from "react";

type Props = {
  /** The case type's statuses, in position order. */
  statuses: readonly ConceptStatus.T[];
  defaultStatusId: ConceptStatus.Id;
  /** Records per status. Unset while the counts load. */
  recordCounts: Partial<Record<ConceptStatus.Id, number>> | undefined;
};

/**
 * A case type's statuses as the people working its records meet them: each
 * one's badge and meaning, how many records hold it, and which one new
 * records start in.
 */
export function CaseTypeStatusList({
  statuses,
  defaultStatusId,
  recordCounts,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <ul className={css.caseTypeStatusList} aria-label={t`Statuses`}>
      {statuses.map((status) => {
        return (
          <CaseTypeStatusListRow
            key={status.id}
            status={status}
            isDefault={status.id === defaultStatusId}
            recordCount={
              recordCounts === undefined
                ? undefined
                : (recordCounts[status.id] ?? 0)
            }
          />
        );
      })}
    </ul>
  );
}
