import { Select } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Box, Group, Stack, Text } from "@mantine/core";
import css from "./TwoDatasetIdentifier.module.css";
import type { ConceptFormType } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { ComboboxItem } from "@mantine/core";

type Props = {
  conceptForm: ConceptFormType;
  conceptName: string;
  leftDatasetName: string;
  rightDatasetName: string;
  leftOptions: ComboboxItem[];
  rightOptions: ComboboxItem[];
};

const SELECT_CLASS_NAMES = {
  label: "text-dimmed text-sm text-neutral-500",
  input: "text-center font-semibold",
};

/**
 * Side-by-side join key selectors rendered by `IdentifierBlock` for two
 * datasets.
 */
export function TwoDatasetIdentifier(props: Readonly<Props>): JSX.Element {
  const { conceptForm, conceptName } = props;
  const { t } = useLingui();

  return (
    <Stack gap="sm">
      <Text size="sm">
        <Trans>We should join data into the same {conceptName} when…</Trans>
      </Text>
      <Group justify="center" gap="xl" wrap="nowrap">
        <Box ta="center" className={css.twoDatasetIdentifierDataset}>
          <Select
            required
            label={props.leftDatasetName}
            data={props.leftOptions}
            placeholder={t`Select column`}
            size="md"
            classNames={SELECT_CLASS_NAMES}
            {...conceptForm.getInputProps(
              "sourceDatasets.0.primaryKeyColumnId",
            )}
          />
        </Box>
        <Text fw={700} size="lg" aria-hidden>
          =
        </Text>
        <Box ta="center" className={css.twoDatasetIdentifierDataset}>
          <Select
            required
            label={props.rightDatasetName}
            data={props.rightOptions}
            placeholder={t`Select column`}
            size="md"
            classNames={SELECT_CLASS_NAMES}
            {...conceptForm.getInputProps(
              "sourceDatasets.1.primaryKeyColumnId",
            )}
          />
        </Box>
      </Group>
    </Stack>
  );
}
