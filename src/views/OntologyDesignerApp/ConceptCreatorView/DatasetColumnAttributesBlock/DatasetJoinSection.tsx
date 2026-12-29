import { Trans } from "@lingui/react/macro";
import { Divider, Stack, Text } from "@mantine/core";
import { IdentifierBlock } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/IdentifierBlock/index";
import type { ConceptFormType } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";

type Props = {
  conceptForm: ConceptFormType;
  conceptName: string;
  sourceDatasetCount: number;
  hasAddedAttributes: boolean;
};

/**
 * Join-key configuration section rendered below the picker in
 * `DatasetColumnAttributesBlock`.
 */
export function DatasetJoinSection({
  conceptForm,
  conceptName,
  sourceDatasetCount,
  hasAddedAttributes,
}: Readonly<Props>): JSX.Element {
  return (
    <>
      <Divider my="xs" />
      {sourceDatasetCount > 1 ? (
        <Stack gap="xs">
          <Text fw={500}>
            <Trans>Configure how to join datasets</Trans>
          </Text>
          <Text c="dimmed" size="sm">
            <Trans>
              For each dataset, pick the column that uniquely identifies a{" "}
              {conceptName}. We use those columns to merge rows into one record.
            </Trans>
          </Text>
        </Stack>
      ) : null}
      {hasAddedAttributes ? (
        <IdentifierBlock conceptForm={conceptForm} conceptName={conceptName} />
      ) : (
        <Text>
          <Trans>No columns have been added yet.</Trans>
        </Text>
      )}
    </>
  );
}
