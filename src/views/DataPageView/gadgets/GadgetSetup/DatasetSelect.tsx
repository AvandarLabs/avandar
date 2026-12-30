import { Select } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { useSetupDatasets } from "./useSetupDatasets";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";

function _getDatasetOptions({
  datasets,
  usedDatasetIds,
}: {
  datasets: readonly Dataset.WithColumns[];
  usedDatasetIds: readonly string[];
}) {
  const options = datasets.map(({ id, name }) => {
    return {
      value: String(id),
      label: name,
    };
  });
  const byId = new Map(
    options.map((option) => {
      return [option.value, option];
    }),
  );
  const onPage = usedDatasetIds.flatMap((id) => {
    return byId.get(id) ?? [];
  });
  const other = options.filter((option) => {
    return !usedDatasetIds.includes(option.value);
  });
  return { onPage, other };
}

/**
 * Puts data in page reading order ahead of other workspace data in setup
 * fields.
 */
export function DatasetSelect({
  value,
  usedDatasetIds,
  onChange,
  label,
}: Readonly<{
  value?: string;
  usedDatasetIds: readonly string[];
  onChange: (id: string) => void;
  label?: string;
}>): ReactNode {
  const { t } = useLingui();
  const datasets = useSetupDatasets();
  const { onPage, other } = _getDatasetOptions({ datasets, usedDatasetIds });
  return (
    <Select
      label={label ?? t`From`}
      value={value ?? null}
      searchable
      allowDeselect={false}
      data={[
        { group: t`On this page`, items: onPage },
        { group: t`Other data`, items: other },
      ].filter((group) => {
        return group.items.length;
      })}
      onChange={(id) => {
        if (id !== null) {
          onChange(id);
        }
      }}
    />
  );
}
