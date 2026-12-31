import { useLingui } from "@lingui/react/macro";
import { Radio, Stack } from "@mantine/core";
import { DataPageFilters } from "$/models/DataPage/filters/DataPageFilters/DataPageFilters";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { useSetupDatasets } from "@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

/** The type of the first dataset field a filter reads. */
function useFieldType(
  filter: Readonly<DataPageDocument.Filter>,
): AvaDataType.T | undefined {
  const datasets = useSetupDatasets();
  const [target] = filter.targets;
  if (!target || !("datasetId" in target)) {
    return undefined;
  }
  return datasets
    .find(({ id }) => {
      return id === target.datasetId;
    })
    ?.columns.find(({ name }) => {
      return name === target.columnName;
    })?.dataType;
}

/** What people can choose with a filter, as far as its field suits it. */
export function FilterModeChoice({
  filter,
  onChange,
}: Readonly<{
  filter: DataPageDocument.Filter;
  onChange: (filter: DataPageDocument.Filter) => void;
}>): ReactNode {
  const { t } = useLingui();
  const fieldType = useFieldType(filter);
  const isDate = fieldType === "date" || fieldType === "timestamp";
  const isText = !!fieldType && AvaDataType.isText(fieldType);
  // The current kind stays listed even when the field no longer suits it.
  const modes = [
    { mode: "select_single" as const, label: t`One value`, isOffered: true },
    {
      mode: "select_multi" as const,
      label: t`Several values`,
      isOffered: true,
    },
    { mode: "contains" as const, label: t`Text`, isOffered: isText },
    { mode: "date_range" as const, label: t`Dates`, isOffered: isDate },
  ].filter(({ mode, isOffered }) => {
    return isOffered || filter.mode === mode;
  });

  return (
    <Radio.Group
      label={t`People can choose`}
      value={filter.mode}
      onChange={(mode) => {
        onChange(
          DataPageFilters.withMode(
            filter,
            mode as DataPageDocument.Filter["mode"],
          ),
        );
      }}
    >
      <Stack gap="xs" mt="xs">
        {modes.map(({ mode, label }) => {
          return <Radio key={mode} value={mode} label={label} />;
        })}
      </Stack>
    </Radio.Group>
  );
}
