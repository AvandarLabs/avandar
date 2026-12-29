import { propEq } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { TextInput } from "@mantine/core";
import { IconSearch } from "@tabler/icons-react";
import { useMemo, useState } from "react";
import { SaveToDashboardListBox } from "@/views/DataExplorerApp/SaveToDashboardModal/SaveToDashboardListBox";
import { SaveToDashboardListFooter } from "@/views/DataExplorerApp/SaveToDashboardModal/SaveToDashboardListFooter";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { DashboardId } from "$/models/Dashboard/Dashboard.types";

type Props = {
  dashboards: readonly Dashboard.T[];
  isLoading: boolean;
  isSaving: boolean;
  isDisabled: boolean;
  onSwitchToCreate: () => void;
  onCancel: () => void;
  onSelectAndSave: (dashboard: Dashboard.T) => void;
};

function _filterDashboards({
  dashboards,
  searchQuery,
}: {
  dashboards: readonly Dashboard.T[];
  searchQuery: string;
}): readonly Dashboard.T[] {
  const trimmed = searchQuery.trim().toLowerCase();
  if (trimmed.length === 0) {
    return dashboards;
  }
  return dashboards.filter((dashboard) => {
    return dashboard.name.toLowerCase().includes(trimmed);
  });
}

/**
 * "Pick a dashboard" portion of `SaveToDashboardModal`.
 *
 * Owns its own search and selection state. The selected dashboard is handed
 * back to the parent via `onSelectAndSave` so the parent can run the actual
 * insert mutation and surface the toast.
 */
export function SaveToDashboardListMode(props: Props): JSX.Element {
  const { t } = useLingui();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDashboardId, setSelectedDashboardId] =
    useState<DashboardId | null>(null);
  const filteredDashboards = useMemo(() => {
    return _filterDashboards({ dashboards: props.dashboards, searchQuery });
  }, [props.dashboards, searchQuery]);

  const onSave = () => {
    const targetDashboard = selectedDashboardId
      ? props.dashboards.find(propEq("id", selectedDashboardId))
      : undefined;
    if (targetDashboard) {
      props.onSelectAndSave(targetDashboard);
    }
  };

  return (
    <>
      <TextInput
        placeholder={t`Search dashboards`}
        leftSection={<IconSearch size={16} />}
        value={searchQuery}
        onChange={(event) => {
          setSearchQuery(event.currentTarget.value);
        }}
        aria-label={t`Search dashboards`}
      />
      <SaveToDashboardListBox
        dashboards={filteredDashboards}
        isLoading={props.isLoading}
        searchQuery={searchQuery}
        selectedDashboardId={selectedDashboardId}
        onSelect={setSelectedDashboardId}
      />
      <SaveToDashboardListFooter
        isSaving={props.isSaving}
        isSaveDisabled={!selectedDashboardId || props.isDisabled}
        onSwitchToCreate={props.onSwitchToCreate}
        onCancel={props.onCancel}
        onSave={onSave}
      />
    </>
  );
}
