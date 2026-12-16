import { Trans, useLingui } from "@lingui/react/macro";
import { Card, Table, Text } from "@mantine/core";
import { ClarificationLogRow } from "./ClarificationLogRow";
import { PrivacyLogTableHeader } from "./PrivacyLogTableHeader";
import type { ClarificationAuditEntry } from "@/models/privacy/ClarificationAuditEntry/ClarificationAuditEntry";
import type { ReactNode } from "react";

type ClarificationOutcome = ClarificationAuditEntry.T["outcome"];

type Props = {
  entries: readonly ClarificationAuditEntry.T[];
  outcomeLabels: Readonly<Record<ClarificationOutcome, string>>;
  legacyOutcomeLabels: Readonly<Record<string, string>>;
};

/** Renders the empty card or populated clarification log table. */
export function ClarificationLogTable({
  entries,
  outcomeLabels,
  legacyOutcomeLabels,
}: Props): ReactNode {
  const { t } = useLingui();
  if (entries.length === 0) {
    return (
      <Card withBorder>
        <Text size="sm" c="dimmed" ta="center">
          <Trans>
            No clarifications yet. The log fills in as the chat asks clarifying
            questions.
          </Trans>
        </Text>
      </Card>
    );
  }
  return (
    <Table striped withTableBorder>
      <PrivacyLogTableHeader
        labels={[t`When`, t`Turn`, t`Shape`, t`Outcome`, t`Time to answer`]}
      />
      <Table.Tbody>
        {entries.map((entry) => {
          return (
            <ClarificationLogRow
              key={entry.id}
              entry={entry}
              outcomeLabels={outcomeLabels}
              legacyOutcomeLabels={legacyOutcomeLabels}
            />
          );
        })}
      </Table.Tbody>
    </Table>
  );
}
