import { prop } from "@avandar/utils";
import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { useState } from "react";
import { ColumnSharingActions } from "@/components/privacy/ColumnSharingPrompt/ColumnSharingActions";
import { ColumnSharingChoices } from "@/components/privacy/ColumnSharingPrompt/ColumnSharingChoices";
import type { ColumnLabelList } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelList";

/** What the person chose: the ticked columns, or none of them. */
export type ColumnSharingAnswer =
  | { kind: "shared"; columnNames: readonly string[] }
  | { kind: "refused" };

type Props = {
  datasetName: string;
  /** Exactly the lists that would be sent. */
  lists: readonly ColumnLabelList[];
  onAnswer: (answer: ColumnSharingAnswer) => void;
};

/**
 * Asks whether the AI may read the values some columns use. Shows every
 * value that would be sent, one checkbox per column, all ticked at first.
 * Opened by `openColumnSharingPrompt`.
 */
export function ColumnSharingPrompt({
  datasetName,
  lists,
  onAnswer,
}: Readonly<Props>): React.ReactNode {
  const [tickedNames, setTickedNames] = useState(() => {
    return lists.map(prop("columnName"));
  });

  return (
    <Stack gap="md">
      <Text size="sm" tabIndex={-1} data-autofocus>
        <Trans>
          To answer your question, the AI needs to read the values used in these
          columns of <strong dir="auto">{datasetName}</strong>. It will not see
          any rows.
        </Trans>
      </Text>
      <ColumnSharingChoices
        lists={lists}
        tickedNames={tickedNames}
        onChange={setTickedNames}
      />
      <Text size="xs" c="neutral.7">
        <Trans>
          This browser remembers your choice for this dataset. You can stop
          sharing from the top of the chat.
        </Trans>
      </Text>
      <ColumnSharingActions
        canShare={tickedNames.length > 0}
        onRefuseClick={() => {
          onAnswer({ kind: "refused" });
        }}
        onShareClick={() => {
          onAnswer({ kind: "shared", columnNames: tickedNames });
        }}
      />
    </Stack>
  );
}
