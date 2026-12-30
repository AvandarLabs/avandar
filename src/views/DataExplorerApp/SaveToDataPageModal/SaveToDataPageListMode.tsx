import { propEq } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { TextInput } from "@mantine/core";
import { IconSearch } from "@tabler/icons-react";
import { useMemo, useState } from "react";
import { SaveToDataPageListBox } from "@/views/DataExplorerApp/SaveToDataPageModal/SaveToDataPageListBox";
import { SaveToDataPageListFooter } from "@/views/DataExplorerApp/SaveToDataPageModal/SaveToDataPageListFooter";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageId } from "$/models/DataPage/DataPage.types";

type Props = {
  dataPages: readonly DataPage.T[];
  isLoading: boolean;
  isSaving: boolean;
  isDisabled: boolean;
  onSwitchToCreate: () => void;
  onCancel: () => void;
  onSelectAndSave: (dataPage: DataPage.T) => void;
};

function _filterDataPages({
  dataPages,
  searchQuery,
}: {
  dataPages: readonly DataPage.T[];
  searchQuery: string;
}): readonly DataPage.T[] {
  const trimmed = searchQuery.trim().toLowerCase();
  if (trimmed.length === 0) {
    return dataPages;
  }
  return dataPages.filter((dataPage) => {
    return dataPage.name.toLowerCase().includes(trimmed);
  });
}

/**
 * "Pick a data page" portion of `SaveToDataPageModal`.
 *
 * Owns its own search and selection state. The selected data page is handed
 * back to the parent via `onSelectAndSave` so the parent can run the actual
 * insert mutation and surface the toast.
 */
export function SaveToDataPageListMode(props: Props): JSX.Element {
  const { t } = useLingui();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDataPageId, setSelectedDataPageId] =
    useState<DataPageId | null>(null);
  const filteredDataPages = useMemo(() => {
    return _filterDataPages({ dataPages: props.dataPages, searchQuery });
  }, [props.dataPages, searchQuery]);

  const onSave = () => {
    const targetDataPage = selectedDataPageId
      ? props.dataPages.find(propEq("id", selectedDataPageId))
      : undefined;
    if (targetDataPage) {
      props.onSelectAndSave(targetDataPage);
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
      <SaveToDataPageListBox
        dataPages={filteredDataPages}
        isLoading={props.isLoading}
        searchQuery={searchQuery}
        selectedDataPageId={selectedDataPageId}
        onSelect={setSelectedDataPageId}
      />
      <SaveToDataPageListFooter
        isSaving={props.isSaving}
        isSaveDisabled={!selectedDataPageId || props.isDisabled}
        onSwitchToCreate={props.onSwitchToCreate}
        onCancel={props.onCancel}
        onSave={onSave}
      />
    </>
  );
}
