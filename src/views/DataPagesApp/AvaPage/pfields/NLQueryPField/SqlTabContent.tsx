import { cssAvaVar } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Paper } from "@mantine/core";
import { AvaSqlBlock } from "@/components/sql/AvaSqlBlock/AvaSqlBlock";
import { SqlQueryEditPanel } from "@/components/sql/SqlEditor/SqlQueryEditPanel";
import type { ReactNode } from "react";

type Props = {
  rawSql: string;
  isEditMode: boolean;
  onSubmitSql: (nextSql: string) => void;
  onCancelEdit: () => void;
};

/** Renders either the editable SQL query panel or the read-only SQL block. */
export function SqlTabContent({
  rawSql,
  isEditMode,
  onSubmitSql,
  onCancelEdit,
}: Props): ReactNode {
  const { t } = useLingui();
  if (isEditMode) {
    return (
      <SqlQueryEditPanel
        initialSql={rawSql}
        submitButtonLabel={t`Save and re-run query`}
        cancelButtonLabel={t`Cancel`}
        onSubmit={onSubmitSql}
        onCancel={onCancelEdit}
      />
    );
  }
  return (
    <Paper
      p="sm"
      style={{
        backgroundColor: cssAvaVar("surface-body"),
        border: `1px solid ${cssAvaVar("border-default")}`,
      }}
    >
      <AvaSqlBlock value={rawSql} readOnly minRows={6} />
    </Paper>
  );
}
