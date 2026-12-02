import { Select } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  ConceptFormType,
  ConceptFormValues,
} from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { ComboboxItem } from "@mantine/core";

type Props = {
  conceptForm: ConceptFormType;
  conceptName: string;
  sourceDatasets: ConceptFormValues["sourceDatasets"];
  fieldOptionsByDatasetId: Partial<Record<Dataset.Id, ComboboxItem[]>>;
};

/** Stacked join key selectors rendered by `IdentifierBlock` for 3+ datasets. */
export function MultiDatasetIdentifier({
  conceptForm,
  conceptName,
  sourceDatasets,
  fieldOptionsByDatasetId,
}: Readonly<Props>): JSX.Element {
  const { t } = useLingui();

  return (
    <Stack gap="sm">
      <Text size="sm">
        <Trans>We should join data into the same {conceptName} when…</Trans>
      </Text>
      {sourceDatasets.map(({ dataset }, idx) => {
        const fieldOptions = fieldOptionsByDatasetId[dataset.id] ?? [];
        return (
          <Stack key={dataset.id}>
            <Select
              required
              label={dataset.name}
              data={fieldOptions}
              placeholder={t`Select column`}
              size="md"
              classNames={{
                label: "text-dimmed text-sm text-neutral-500",
                input: "font-semibold",
              }}
              {...conceptForm.getInputProps(
                `sourceDatasets.${idx}.primaryKeyColumnId`,
              )}
            />
            {idx !== sourceDatasets.length - 1 ? (
              <Text fw={500} size="lg" aria-hidden>
                {idx > 0 ? (
                  <Trans>and is also equal to...</Trans>
                ) : (
                  <Trans>is equal to...</Trans>
                )}
              </Text>
            ) : null}
          </Stack>
        );
      })}
    </Stack>
  );
}
