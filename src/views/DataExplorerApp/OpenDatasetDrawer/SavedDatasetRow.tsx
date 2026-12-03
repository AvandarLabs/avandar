import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Badge, Text, UnstyledButton } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import { clsx } from "clsx";
import css from "@/views/DataExplorerApp/OpenDatasetDrawer/OpenDatasetModal.module.css";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
  sourceTypeLabel: string;
  isSelected: boolean;
  isBusy: boolean;
  onSelect: () => void;
  onDelete: () => void;
};

/** Single selectable dataset option row inside SavedDatasetsList. */
export function SavedDatasetRow({
  dataset,
  sourceTypeLabel,
  isSelected,
  isBusy,
  onSelect,
  onDelete,
}: Props): ReactNode {
  const { t } = useLingui();
  return (
    <UnstyledButton
      role="option"
      aria-selected={isSelected}
      className={clsx(css.row, isSelected ? css.rowSelected : null)}
      onClick={onSelect}
    >
      <Text size="sm" className={css.rowName}>
        {dataset.name}
      </Text>
      <Badge color="neutral" variant="light" size="sm" className={css.rowType}>
        {sourceTypeLabel}
      </Badge>
      <ActionIcon
        size="md"
        variant="subtle"
        color="red"
        className={css.rowDelete}
        disabled={isBusy}
        aria-label={t`Delete ${dataset.name}`}
        onClick={(event) => {
          event.stopPropagation();
          onDelete();
        }}
      >
        <IconTrash size={16} />
      </ActionIcon>
    </UnstyledButton>
  );
}
