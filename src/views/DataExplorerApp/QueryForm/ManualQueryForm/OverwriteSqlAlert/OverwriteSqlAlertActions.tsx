import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import css from "@/views/DataExplorerApp/QueryForm/ManualQueryForm/OverwriteSqlAlert/OverwriteSqlAlert.module.css";
import type { ReactNode } from "react";

type Props = {
  onOverwrite: () => void;
  onDismiss: () => void;
};

/** Inline action buttons for confirming or dismissing SQL overwrite. */
export function OverwriteSqlAlertActions({
  onOverwrite,
  onDismiss,
}: Props): ReactNode {
  return (
    <>
      <Text
        component="button"
        type="button"
        size="xs"
        fw={600}
        c="red"
        onClick={onOverwrite}
        data-testid="overwrite-sql-confirm"
        className={css.unstyledButton}
      >
        <Trans>Overwrite SQL with form changes</Trans>
      </Text>
      <Text
        component="button"
        type="button"
        size="xs"
        c="dimmed"
        onClick={onDismiss}
        data-testid="overwrite-sql-cancel"
        className={css.unstyledButton}
      >
        <Trans>Keep SQL as-is</Trans>
      </Text>
    </>
  );
}
