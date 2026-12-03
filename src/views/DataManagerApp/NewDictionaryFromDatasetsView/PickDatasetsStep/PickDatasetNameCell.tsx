import { Table, Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  name: string;
  isDimmed: boolean;
  noteId: string;
  note: ReactNode;
};

/** The dataset's name, with a dimmed note under it when there is one. */
export function PickDatasetNameCell(props: Readonly<Props>): ReactNode {
  return (
    <Table.Td>
      <Text size="sm" fw={500} c={props.isDimmed ? "dimmed" : undefined}>
        {props.name}
      </Text>
      {props.note ? (
        <Text id={props.noteId} size="xs" c="dimmed">
          {props.note}
        </Text>
      ) : null}
    </Table.Td>
  );
}
