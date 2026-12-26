import { Badge, Table, Text } from "@mantine/core";
import { ConsentLogDetectedBadges } from "./ConsentLogDetectedBadges";
import type { ConsentAuditEntry } from "@/models/privacy/ConsentAuditEntry/ConsentAuditEntry";
import type { ReactNode } from "react";

const DECISION_COLOR: Record<ConsentAuditEntry.T["decision"], string> = {
  approved: "green",
  used_suggestion: "blue",
  cancelled: "neutral",
  edited: "yellow",
};

type Props = {
  entry: ConsentAuditEntry.T;
  contextLabel: string;
  decisionLabel: string;
};

/** Single consent-decision audit row inside ConsentLogPanel. */
export function ConsentLogRow({
  entry,
  contextLabel,
  decisionLabel,
}: Props): ReactNode {
  return (
    <Table.Tr>
      <Table.Td>
        <Text size="xs">{new Date(entry.timestamp).toLocaleString()}</Text>
      </Table.Td>
      <Table.Td>
        <Text size="sm">{contextLabel}</Text>
      </Table.Td>
      <Table.Td>
        <Badge color={DECISION_COLOR[entry.decision]} size="sm" variant="light">
          {decisionLabel}
        </Badge>
      </Table.Td>
      <Table.Td>
        <ConsentLogDetectedBadges
          detectedPii={entry.detectedPii}
          detectedBias={entry.detectedBias}
        />
      </Table.Td>
      <Table.Td>
        {entry.sourceColumn ? (
          <Text size="xs" ff="monospace">
            {entry.sourceColumn}
          </Text>
        ) : (
          <Text size="xs" c="dimmed">
            —
          </Text>
        )}
      </Table.Td>
    </Table.Tr>
  );
}
