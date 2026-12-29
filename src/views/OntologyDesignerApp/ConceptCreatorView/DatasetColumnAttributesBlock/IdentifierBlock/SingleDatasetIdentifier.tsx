import { Select } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ComboboxItem } from "@mantine/core";
import type { UseFieldReturnType } from "@mantine/form";

type Props = {
  /** The form field that holds the dataset's ID column. */
  primaryKeyField: UseFieldReturnType<DatasetColumn.Id | undefined>;
  conceptName: string;
  datasetName: string | undefined;
  fieldOptions: ComboboxItem[];
};

/**
 * Primary-key column selector rendered by `IdentifierBlock` for one dataset.
 */
export function SingleDatasetIdentifier(props: Readonly<Props>): JSX.Element {
  const { primaryKeyField, conceptName, fieldOptions } = props;
  const { t } = useLingui();

  return (
    <Stack>
      <Text>
        <Trans>
          For dataset{" "}
          <Text span fw="bold">
            {props.datasetName}
          </Text>
          , choose the column to use as the {conceptName} ID
        </Trans>
      </Text>
      <Select
        required
        data={fieldOptions}
        placeholder={t`Select a field`}
        radius="md"
        {...primaryKeyField.getInputProps()}
      />
    </Stack>
  );
}
