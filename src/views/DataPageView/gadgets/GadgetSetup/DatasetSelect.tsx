import { Select } from "@avandar/ui";
import { where } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";

/** Lists readable workspace data and its fields for chart and number setup. */
export function useSetupDatasets(): readonly Dataset.WithColumns[] {
  const workspace = useCurrentWorkspace();
  const [datasets] = DatasetClient.useGetAllDatasetsWithColumns(where("workspace_id", "eq", workspace.id));
  return datasets ?? [];
}

/** Puts data in page reading order ahead of other workspace data in setup fields. */
export function DatasetSelect({ value, usedDatasetIds, onChange, label }: Readonly<{
  value?: string;
  usedDatasetIds: readonly string[];
  onChange: (id: string) => void;
  label?: string;
}>): ReactNode {
  const { t } = useLingui();
  const datasets = useSetupDatasets();
  const options = datasets.map(({ id, name }) => ({ value: String(id), label: name }));
  const byId = new Map(options.map(option => [option.value, option]));
  const onPage = usedDatasetIds.flatMap(id => byId.get(id) ?? []);
  const other = options.filter(option => !usedDatasetIds.includes(option.value));
  return <Select label={label ?? t`From`} value={value ?? null} searchable allowDeselect={false}
    data={[{ group: t`On this page`, items: onPage }, { group: t`Other data`, items: other }].filter(group => group.items.length)}
    onChange={id => { if (id !== null) onChange(id); }} />;
}
