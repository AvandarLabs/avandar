import { useLingui } from "@lingui/react/macro";
import { Loader, Select } from "@mantine/core";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";

/** Select option for a dataset the user can apply a dictionary to. */
export type EditableDatasetOption = {
  value: Dataset.Id;
  label: string;
};

type Props = {
  options: readonly EditableDatasetOption[];
  isLoading: boolean;
  datasetId: Dataset.Id | undefined;
  onChange: (datasetId: Dataset.Id | undefined) => void;
};

/** A searchable list of the datasets the user can apply a dictionary to. */
export function ApplyToDatasetSelect({
  options,
  isLoading,
  datasetId,
  onChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const emptyMessage =
    options.length === 0
      ? t`You can't edit any dataset in this workspace`
      : t`No dataset has that name`;
  return (
    <Select
      label={t`Dataset`}
      data={[...options]}
      value={datasetId ?? null}
      onChange={(value) => {
        onChange(
          options.find((option) => {
            return option.value === value;
          })?.value,
        );
      }}
      searchable
      disabled={isLoading}
      placeholder={isLoading ? t`Loading datasets…` : undefined}
      rightSection={isLoading ? <Loader size="xs" /> : undefined}
      nothingFoundMessage={isLoading ? undefined : emptyMessage}
    />
  );
}
