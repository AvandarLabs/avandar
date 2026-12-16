import { Trans } from "@lingui/react/macro";
import { Badge, Group, Text, UnstyledButton } from "@mantine/core";
import { avaDataTypeLabel } from "$/copy/avaDataTypeLabel";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { ReactNode } from "react";

type Props = {
  column: CrosswalkDraft.Column;
  isSelected: boolean;
  onSelect: () => void;
};

/**
 * A column of the combined dataset: its name, which selects the row, its
 * type, and the Code list tag when a dictionary entry governs it.
 */
export function CombinedColumnCell(props: Readonly<Props>): ReactNode {
  const { column } = props;
  return (
    <>
      <Group gap="xs" wrap="nowrap">
        <UnstyledButton
          fw={500}
          fz="sm"
          aria-current={props.isSelected || undefined}
          onClick={(event) => {
            // The row selects on click too. One click is one selection.
            event.stopPropagation();
            props.onSelect();
          }}
        >
          {column.name}
        </UnstyledButton>
        {column.entryId ? (
          <Badge size="xs" variant="light" color="neutral" tt="none">
            <Trans>Code list</Trans>
          </Badge>
        ) : null}
      </Group>
      <Text size="xs" c="dimmed">
        {avaDataTypeLabel(column.dataType)}
      </Text>
    </>
  );
}
