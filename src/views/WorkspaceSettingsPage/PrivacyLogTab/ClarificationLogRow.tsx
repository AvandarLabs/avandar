import { Trans } from "@lingui/react/macro";
import { Badge, Table, Text } from "@mantine/core";
import type { ClarificationAuditEntry } from "@/models/privacy/ClarificationAuditEntry/ClarificationAuditEntry";
import type { ReactNode } from "react";

type ClarificationOutcome = ClarificationAuditEntry.T["outcome"];

const OUTCOME_COLOR: Record<ClarificationOutcome, string> = {
  answered: "green",
  cancelled: "neutral",
  cap_reached: "yellow",
  neutral_failure: "red",
};

const LEGACY_OUTCOME_COLOR: Record<string, string> = {
  let_ai_decide: "blue",
};

type Props = {
  entry: ClarificationAuditEntry.T;
  outcomeLabels: Readonly<Record<ClarificationOutcome, string>>;
  legacyOutcomeLabels: Readonly<Record<string, string>>;
};

function _getOutcomeDisplay(props: Props): { color: string; label: string } {
  const outcome = props.entry.outcome;
  return {
    color:
      OUTCOME_COLOR[outcome as ClarificationOutcome] ??
      LEGACY_OUTCOME_COLOR[outcome] ??
      "neutral",
    label:
      props.outcomeLabels[outcome as ClarificationOutcome] ??
      props.legacyOutcomeLabels[outcome] ??
      outcome,
  };
}

/** Single audit table row for ClarificationLogPanel. */
export function ClarificationLogRow(props: Props): ReactNode {
  const { entry } = props;
  const { color, label } = _getOutcomeDisplay(props);

  return (
    <Table.Tr>
      <Table.Td>
        <Text size="xs">{new Date(entry.timestamp).toLocaleString()}</Text>
      </Table.Td>
      <Table.Td>
        <Text size="sm">
          <Trans>{entry.turnNumber} / 3</Trans>
        </Text>
      </Table.Td>
      <Table.Td>
        <Text size="xs" ff="monospace">
          {entry.responseShape}
        </Text>
      </Table.Td>
      <Table.Td>
        <Badge color={color} size="sm" variant="light">
          {label}
        </Badge>
      </Table.Td>
      <Table.Td>
        {entry.timeToAnswerMs !== null ? (
          <Text size="xs">
            <Trans>{Math.round(entry.timeToAnswerMs / 100) / 10}s</Trans>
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
