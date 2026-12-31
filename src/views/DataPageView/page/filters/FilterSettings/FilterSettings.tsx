import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Radio, Stack, TextInput } from "@mantine/core";
import { useState } from "react";
import { DataPageFilters } from "$/models/DataPage/filters/DataPageFilters/DataPageFilters";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { useSetupDatasets } from "@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

type Props = {
  filter: DataPageDocument.Filter;
  onChange: (filter: DataPageDocument.Filter) => void;
  onRemove: () => void;
};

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

/** A filter's name, what people can choose with it, and removing it. */
export function FilterSettings({
  filter,
  onChange,
  onRemove,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [name, setName] = useState(filter.label);
  const [shownLabel, setShownLabel] = useState(filter.label);
  // A name changed from outside, for example by an undo, replaces what is here.
  if (filter.label !== shownLabel) {
    setShownLabel(filter.label);
    setName(filter.label);
  }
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
    <Stack gap="sm">
      <TextInput
        dir="auto"
        label={t`Name`}
        value={name}
        onChange={(event) => {
          const label = event.currentTarget.value;
          setName(label);
          if (label.trim()) {
            onChange({ ...filter, label });
          }
        }}
        onBlur={() => {
          setName(filter.label);
        }}
      />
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
      <Button variant="subtle" color="danger" size="sm" onClick={onRemove}>
        <Trans>Remove filter</Trans>
      </Button>
    </Stack>
  );
}
