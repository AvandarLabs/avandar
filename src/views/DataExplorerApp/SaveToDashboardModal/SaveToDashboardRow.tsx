import { Trans, useLingui } from "@lingui/react/macro";
import { Text, UnstyledButton } from "@mantine/core";
import { IconCheck, IconLayoutDashboard } from "@tabler/icons-react";
import { clsx } from "clsx";
import { formatDashboardDate } from "@/views/DashboardApp/DashboardListView/formatDashboardDate";
import css from "@/views/DataExplorerApp/SaveToDashboardModal/SaveToDashboardModal.module.css";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { ReactNode } from "react";

type Props = {
  dashboard: Dashboard.T;
  isSelected: boolean;
  onSelect: () => void;
};

/** Selectable dashboard option row inside SaveToDashboardListMode. */
export function SaveToDashboardRow({
  dashboard,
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
        {dashboard.name}
      </Text>
      <Text className={css.rowMeta}>
        <Trans>Updated {formatDashboardDate(dashboard.updatedAt, i18n)}</Trans>
      </Text>
      {isSelected ? (
        <IconCheck size={16} stroke={2} className={css.rowCheck} />
      ) : null}
    </UnstyledButton>
  );
}
