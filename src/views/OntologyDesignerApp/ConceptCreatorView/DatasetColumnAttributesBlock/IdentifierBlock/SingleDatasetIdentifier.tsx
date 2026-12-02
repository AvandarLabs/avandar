import { Select } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import type { ConceptFormType } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { ComboboxItem } from "@mantine/core";

type Props = {
  conceptForm: ConceptFormType;
  conceptName: string;
  datasetName: string | undefined;
  fieldOptions: ComboboxItem[];
};

/**
 * Primary-key column selector rendered by `IdentifierBlock` for one dataset.
 */
export function SingleDatasetIdentifier({
  conceptForm,
  conceptName,
  datasetName,
  fieldOptions,
}: Readonly<Props>): JSX.Element {
  const { t } = useLingui();

  return (
    <Stack>
      <Text>
        <Trans>
          For dataset{" "}
          <Text span fw="bold">
            {datasetName}
          </Text>
          , choose the column to use as the {conceptName} ID
        </Trans>
      </Text>
      <Select
        required
        data={fieldOptions}
        placeholder={t`Select a field`}
        radius="md"
        {...conceptForm.getInputProps("sourceDatasets.0.primaryKeyColumnId")}
      />
    </Stack>
  );
}
