import { useLingui } from "@lingui/react/macro";
import { SqlQueryEditPanel } from "@/components/sql/SqlEditor/SqlQueryEditPanel";
import { SqlReadOnlyBlock } from "@/views/DataExplorerApp/SqlQueryView/SqlReadOnlyBlock";
import type { ReactNode } from "react";

const SQL_EDITOR_MIN_ROWS = 10;

type Props = {
  rawSql: string;
  displaySql: string;
  isEditMode: boolean;
  onEnterEdit: () => void;
  onCancelEdit: () => void;
  onSubmitSql: (rawValue: string) => void;
};

/** Switches between the read-only SQL block and the editable SQL panel. */
export function SqlQueryEditorSection({
  rawSql,
  displaySql,
  isEditMode,
  onEnterEdit,
  onCancelEdit,
  onSubmitSql,
}: Props): ReactNode {
  const { t } = useLingui();
  if (isEditMode) {
    return (
      <SqlQueryEditPanel
        initialSql={rawSql}
        submitButtonLabel={t`Re-run query`}
        cancelButtonLabel={t`Cancel`}
        minRows={SQL_EDITOR_MIN_ROWS}
        onSubmit={onSubmitSql}
        onCancel={onCancelEdit}
      />
    );
  }
  return (
    <SqlReadOnlyBlock
      displaySql={displaySql}
      minRows={SQL_EDITOR_MIN_ROWS}
      onEdit={onEnterEdit}
    />
  );
}
