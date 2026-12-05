import { move } from "@dnd-kit/helpers";
import { DragDropProvider } from "@dnd-kit/react";
import { useLingui } from "@lingui/react/macro";
import css from "@/components/caseStatuses/StatusSetEditor/StatusSetEditor.module.css";
import { StatusSetEditorRow } from "@/components/caseStatuses/StatusSetEditor/StatusSetEditorRow";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import type { StatusSetEditorActions } from "@/components/caseStatuses/StatusSetEditor/StatusSetEditor.types";
import type { ReactNode } from "react";

type Props = {
  value: ConceptStatus.SetValue;
  radioName: string;
  errorsByStatusId: Partial<Record<ConceptStatus.Id, string>>;
  actions: StatusSetEditorActions;
};

/** Sortable list of editable status rows inside the status set editor. */
export function StatusSetSortableList(props: Readonly<Props>): ReactNode {
  const { value, radioName, errorsByStatusId, actions } = props;
  const { t } = useLingui();

  return (
    <DragDropProvider
      onDragEnd={(event) => {
        actions.reorderStatuses(move([...value.statuses], event));
      }}
    >
      <div role="radiogroup" aria-label={t`Default status`}>
        <ul className={css.statusSetEditorList}>
          {value.statuses.map((status, index) => {
            return (
              <StatusSetEditorRow
                key={status.id}
                status={status}
                index={index}
                isDefault={status.id === value.defaultStatusId}
                radioName={radioName}
                nameError={errorsByStatusId[status.id]}
                actions={actions}
              />
            );
          })}
        </ul>
      </div>
    </DragDropProvider>
  );
}
