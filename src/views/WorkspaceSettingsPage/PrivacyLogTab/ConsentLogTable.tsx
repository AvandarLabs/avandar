import { Trans, useLingui } from "@lingui/react/macro";
import { Card, Table, Text } from "@mantine/core";
import { ConsentLogRow } from "./ConsentLogRow";
import { PrivacyLogTableHeader } from "./PrivacyLogTableHeader";
import type { ConsentAuditEntry } from "@/models/privacy/ConsentAuditEntry/ConsentAuditEntry";
import type { ReactNode } from "react";

type Props = {
  entries: readonly ConsentAuditEntry.T[];
  contextLabels: Readonly<Record<ConsentAuditEntry.T["context"], string>>;
  decisionLabels: Readonly<Record<ConsentAuditEntry.T["decision"], string>>;
};

/** Renders the empty card or populated consent log table. */
export function ConsentLogTable({
  entries,
  contextLabels,
  decisionLabels,
}: Props): ReactNode {
  const { t } = useLingui();
  if (entries.length === 0) {
    return (
      <Card withBorder>
        <Text size="sm" c="dimmed" ta="center">
          <Trans>
            No entries yet. The log fills in as you approve or cancel sending
            data.
          </Trans>
        </Text>
      </Card>
    );
  }
  return (
    <Table striped withTableBorder>
      <PrivacyLogTableHeader
        labels={[
          t`When`,
          t`Context`,
          t`Decision`,
          t`Detected`,
          t`Source column`,
        ]}
      />
      <Table.Tbody>
        {entries.map((entry) => {
          return (
            <ConsentLogRow
              key={entry.id}
              entry={entry}
              contextLabel={contextLabels[entry.context]}
              decisionLabel={decisionLabels[entry.decision]}
            />
          );
        })}
      </Table.Tbody>
    </Table>
  );
}
