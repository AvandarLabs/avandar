import { Trans, useLingui } from "@lingui/react/macro";
import { Group, Loader, Text } from "@mantine/core";
import css from "@/views/DataExplorerApp/SaveToDataPageModal/SaveToDataPageModal.module.css";
import { SaveToDataPageRow } from "@/views/DataExplorerApp/SaveToDataPageModal/SaveToDataPageRow";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

type Props = {
  dataPages: readonly DataPage.T[];
  isLoading: boolean;
  searchQuery: string;
  selectedDataPageId: DataPage.Id | null;
  onSelect: (dataPageId: DataPage.Id) => void;
};

/** Loading, empty-search, or listbox view of candidate target data pages. */
export function SaveToDataPageListBox(props: Props): ReactNode {
  const { t } = useLingui();

  if (props.isLoading) {
    return (
      <Group justify="center" py="lg">
        <Loader size="sm" />
      </Group>
    );
  }

  if (props.dataPages.length === 0) {
    const { searchQuery } = props;
    return (
      <Text size="sm" c="dimmed" className={css.emptyFilter}>
        <Trans>No dashboards match &ldquo;{searchQuery}&rdquo;.</Trans>
      </Text>
    );
  }

  return (
    <div role="listbox" aria-label={t`Dashboards`} className={css.list}>
      {props.dataPages.map((dataPage) => {
        return (
          <SaveToDataPageRow
            key={dataPage.id}
            dataPage={dataPage}
            isSelected={dataPage.id === props.selectedDataPageId}
            onSelect={() => {
              props.onSelect(dataPage.id);
            }}
          />
        );
      })}
    </div>
  );
}
