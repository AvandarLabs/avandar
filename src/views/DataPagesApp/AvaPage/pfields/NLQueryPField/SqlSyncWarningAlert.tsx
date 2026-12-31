import { Trans, useLingui } from "@lingui/react/macro";
import { Alert, List, Text } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { sqlFailedMappingReasonLabel } from "$/copy/sqlFailedMappingReasonLabel";
import { sqlFailedMappingReasonKey } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/SqlFailedMappingReason.types";
import type { SqlFailedMappingReason } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/SqlFailedMappingReason.types";
import type { ReactNode } from "react";

type Props = {
  sqlSyncWarnings: readonly SqlFailedMappingReason[];
};

/** Warns when SQL cannot be fully represented in the manual query form. */
export function SqlSyncWarningAlert({ sqlSyncWarnings }: Props): ReactNode {
  const { t } = useLingui();
  return (
    <Alert
      icon={<IconAlertTriangle size={16} />}
      color="yellow"
      variant="light"
      title={t`Manual form shows an approximation`}
      data-testid="sql-sync-warning"
    >
      <Text size="xs" mb="xs">
        <Trans>
          Parts of this SQL could not be represented in the Manual form. The
          form shows a best-effort approximation; the SQL above is what actually
          runs.
        </Trans>
      </Text>
      <List size="xs" spacing={2}>
        {sqlSyncWarnings.map((reason) => {
          return (
            <List.Item key={sqlFailedMappingReasonKey(reason)}>
              {sqlFailedMappingReasonLabel(reason)}
            </List.Item>
          );
        })}
      </List>
    </Alert>
  );
}
