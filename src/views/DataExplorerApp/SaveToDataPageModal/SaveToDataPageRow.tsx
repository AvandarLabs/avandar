import { Trans, useLingui } from "@lingui/react/macro";
import { Text, UnstyledButton } from "@mantine/core";
import { IconCheck, IconLayoutDashboard } from "@tabler/icons-react";
import { clsx } from "clsx";
import { formatDataPageDate } from "@/views/DataPagesApp/DataPageListView/formatDataPageDate";
import css from "@/views/DataExplorerApp/SaveToDataPageModal/SaveToDataPageModal.module.css";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

type Props = {
  dataPage: DataPage.T;
  isSelected: boolean;
  onSelect: () => void;
};

/** Selectable data page option row inside SaveToDataPageListMode. */
export function SaveToDataPageRow({
  dataPage,
  isSelected,
  onSelect,
}: Props): ReactNode {
  const { i18n } = useLingui();
  return (
    <UnstyledButton
      role="option"
      aria-selected={isSelected}
      className={clsx(css.row, isSelected ? css.rowSelected : undefined)}
      onClick={onSelect}
    >
      <IconLayoutDashboard size={18} stroke={1.5} className={css.rowIcon} />
      <Text size="sm" className={css.rowName}>
        {dataPage.name}
      </Text>
      <Text className={css.rowMeta}>
        <Trans>Updated {formatDataPageDate(dataPage.updatedAt, i18n)}</Trans>
      </Text>
      {isSelected ? (
        <IconCheck size={16} stroke={2} className={css.rowCheck} />
      ) : null}
    </UnstyledButton>
  );
}
