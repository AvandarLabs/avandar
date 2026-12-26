import { Trans, useLingui } from "@lingui/react/macro";
import { Group, Loader, Text } from "@mantine/core";
import css from "@/views/DataExplorerApp/SaveToDashboardModal/SaveToDashboardModal.module.css";
import { SaveToDashboardRow } from "@/views/DataExplorerApp/SaveToDashboardModal/SaveToDashboardRow";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { ReactNode } from "react";

type Props = {
  dashboards: readonly Dashboard.T[];
  isLoading: boolean;
  searchQuery: string;
  selectedDashboardId: Dashboard.Id | null;
  onSelect: (dashboardId: Dashboard.Id) => void;
};

/** Loading, empty-search, or listbox view of candidate target dashboards. */
export function SaveToDashboardListBox(props: Props): ReactNode {
  const { t } = useLingui();

  if (props.isLoading) {
    return (
      <Group justify="center" py="lg">
        <Loader size="sm" />
      </Group>
    );
  }

  if (props.dashboards.length === 0) {
    const { searchQuery } = props;
    return (
      <Text size="sm" c="dimmed" className={css.emptyFilter}>
        <Trans>No dashboards match &ldquo;{searchQuery}&rdquo;.</Trans>
      </Text>
    );
  }

  return (
    <div role="listbox" aria-label={t`Dashboards`} className={css.list}>
      {props.dashboards.map((dashboard) => {
        return (
          <SaveToDashboardRow
            key={dashboard.id}
            dashboard={dashboard}
            isSelected={dashboard.id === props.selectedDashboardId}
            onSelect={() => {
              props.onSelect(dashboard.id);
            }}
          />
        );
      })}
    </div>
  );
}
