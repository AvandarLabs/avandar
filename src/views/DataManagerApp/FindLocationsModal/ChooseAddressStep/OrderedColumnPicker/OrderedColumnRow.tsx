import { ActionIcon } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Group, List, Text } from "@mantine/core";
import { IconArrowDown, IconArrowUp, IconX } from "@tabler/icons-react";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ReactNode } from "react";

type Props = Readonly<{
  column: DatasetColumn.T;
  isFirst: boolean;
  isLast: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
}>;

function RowButton(props: {
  label: string;
  icon: ReactNode;
  disabled?: boolean;
  onClick: () => void;
}): JSX.Element {
  return (
    <ActionIcon
      variant="subtle"
      color="neutral"
      size="sm"
      tooltip={props.label}
      aria-label={props.label}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      {props.icon}
    </ActionIcon>
  );
}

/** One chosen address column, with buttons to move it or remove it. */
export function OrderedColumnRow(props: Props): JSX.Element {
  const { t } = useLingui();
  const columnName = props.column.name;
  return (
    <List.Item>
      <Group justify="space-between" wrap="nowrap" gap="xs">
        <Text size="sm">{columnName}</Text>
        <Group gap={4} wrap="nowrap">
          <RowButton
            label={t`Move ${columnName} up`}
            icon={<IconArrowUp size={14} aria-hidden />}
            disabled={props.isFirst}
            onClick={props.onMoveUp}
          />
          <RowButton
            label={t`Move ${columnName} down`}
            icon={<IconArrowDown size={14} aria-hidden />}
            disabled={props.isLast}
            onClick={props.onMoveDown}
          />
          <RowButton
            label={t`Remove ${columnName}`}
            icon={<IconX size={14} aria-hidden />}
            onClick={props.onRemove}
          />
        </Group>
      </Group>
    </List.Item>
  );
}
