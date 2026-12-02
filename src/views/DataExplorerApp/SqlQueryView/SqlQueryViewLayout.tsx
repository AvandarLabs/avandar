import { isDefined, matchLiteral } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Alert, Stack } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { SettingsColumns } from "@/components/SettingsColumns/SettingsColumns";
import css from "./SqlQueryView.module.css";
import type {
  SettingsColumnGroup,
  SettingsColumnsLayout,
} from "@/components/SettingsColumns/SettingsColumns";
import type { ReactNode } from "react";

/** Narrowest the SQL editor column may get before the notes column wraps. */
const SQL_COLUMN_MIN_WIDTH = 320;

type Props = {
  layout: SettingsColumnsLayout;
  hasSyncWarnings: boolean;
  syncWarningNotes: ReactNode;
  editor: ReactNode;
};

/** Arranges the SQL editor and optional sync warnings in columns or stacked. */
export function SqlQueryViewLayout(props: Props): ReactNode {
  const { t } = useLingui();
  const groups: SettingsColumnGroup[] = [
    { id: "sql", title: "SQL", content: props.editor },
    props.hasSyncWarnings
      ? {
          id: "sync-notes",
          title: t`Manual form shows an approximation`,
          content: props.syncWarningNotes,
        }
      : undefined,
  ].filter(isDefined);

  return matchLiteral(props.layout, {
    columns: () => {
      return (
        <SettingsColumns
          groups={groups}
          layout="columns"
          minColumnWidth={SQL_COLUMN_MIN_WIDTH}
        />
      );
    },
    stacked: () => {
      return (
        <Stack gap="xs" px="sm" className={css.root}>
          {props.hasSyncWarnings ? (
            <Alert
              icon={<IconAlertTriangle size={16} />}
              color="yellow"
              variant="light"
              title={t`Manual form shows an approximation`}
            >
              {props.syncWarningNotes}
            </Alert>
          ) : null}
          {props.editor}
        </Stack>
      );
    },
  });
}
