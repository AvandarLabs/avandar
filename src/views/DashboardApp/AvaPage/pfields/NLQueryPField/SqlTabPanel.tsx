import { Trans } from "@lingui/react/macro";
import { Button, Fieldset, Group, Stack } from "@mantine/core";
import { useState } from "react";
import { SqlSyncWarningAlert } from "./SqlSyncWarningAlert";
import { SqlTabContent } from "./SqlTabContent";
import css from "./NLQueryPField.module.css";
import type { SqlFailedMappingReason } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/SqlFailedMappingReason.types";
import type { ReactElement } from "react";

type Props = {
  rawSql: string;
  isStructuredQueryInSync: boolean;
  sqlSyncWarnings: readonly SqlFailedMappingReason[];
  onSubmitSql: (nextSql: string) => void;
};

/** Shows generated SQL and lets the user edit it directly. */
export function SqlTabPanel(props: Props): ReactElement {
  const [isEditSQLMode, setIsEditSQLMode] = useState(false);

  return (
    <Stack gap="sm" px="sm">
      {!props.isStructuredQueryInSync && props.sqlSyncWarnings.length > 0 ? (
        <SqlSyncWarningAlert sqlSyncWarnings={props.sqlSyncWarnings} />
      ) : null}
      <Fieldset
        legend={
          <Group justify="space-between" w="100%">
            <span>
              <Trans>Generated SQL</Trans>
            </span>
            {!isEditSQLMode ? (
              <Button
                size="xs"
                variant="subtle"
                onClick={() => {
                  setIsEditSQLMode(true);
                }}
              >
                <Trans>Edit query</Trans>
              </Button>
            ) : null}
          </Group>
        }
        className={css.sqlFieldset}
      >
        <Stack gap="sm">
          <SqlTabContent
            rawSql={props.rawSql}
            isEditMode={isEditSQLMode}
            onSubmitSql={(nextRawSql) => {
              setIsEditSQLMode(false);
              props.onSubmitSql(nextRawSql);
            }}
            onCancelEdit={() => {
              setIsEditSQLMode(false);
            }}
          />
        </Stack>
      </Fieldset>
    </Stack>
  );
}
