import { useLingui } from "@lingui/react/macro";
import { Group, List, Text } from "@mantine/core";
import { IconArrowDown, IconArrowUp, IconX } from "@tabler/icons-react";
import { RowButton } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/OrderedColumnPicker/RowButton";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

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

/** One chosen address column, with buttons to move it or remove it. */
export function OrderedColumnRow({
  column,
  isFirst,
  onMoveUp,
  isLast,
  onMoveDown,
  removeButtonId,
  onRemove,
}: Props): JSX.Element {
  const { t } = useLingui();
  const columnName = column.name;
  return (
    <List.Item>
      <Group justify="space-between" wrap="nowrap" gap="xs">
        <Text size="sm">{columnName}</Text>
        <Group gap={4} wrap="nowrap">
          <RowButton
            label={t`Move ${columnName} up`}
            icon={<IconArrowUp size={14} aria-hidden />}
            isDisabled={isFirst}
            onClick={onMoveUp}
          />
          <RowButton
            label={t`Move ${columnName} down`}
            icon={<IconArrowDown size={14} aria-hidden />}
            isDisabled={isLast}
            onClick={onMoveDown}
          />
          <RowButton
            id={removeButtonId}
            label={t`Remove ${columnName}`}
            icon={<IconX size={14} aria-hidden />}
            onClick={onRemove}
          />
        </Group>
      </Group>
    </List.Item>
  );
}
