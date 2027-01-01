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

  /** Lets the list move focus here when another column is removed. */
  removeButtonId: string;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
}>;

function RowButton(props: {
  id?: string;
  label: string;
  icon: ReactNode;
  isDisabled?: boolean;
  onClick: () => void;
}): JSX.Element {
  const { isDisabled = false } = props;
  return (
    <ActionIcon
      id={props.id}
      variant="subtle"
      color="neutral"
      size="sm"
      tooltip={props.label}
      aria-label={props.label}
      // `data-disabled` rather than `disabled`, so a column moved as far as it
      // goes does not drop keyboard focus from the button that moved it.
      data-disabled={isDisabled || undefined}
      onClick={() => {
        if (!isDisabled) {
          props.onClick();
        }
      }}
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
            isDisabled={props.isFirst}
            onClick={props.onMoveUp}
          />
          <RowButton
            label={t`Move ${columnName} down`}
            icon={<IconArrowDown size={14} aria-hidden />}
            isDisabled={props.isLast}
            onClick={props.onMoveDown}
          />
          <RowButton
            id={props.removeButtonId}
            label={t`Remove ${columnName}`}
            icon={<IconX size={14} aria-hidden />}
            onClick={props.onRemove}
          />
        </Group>
      </Group>
    </List.Item>
  );
}
