import { Group, Stack, Text } from "@mantine/core";
import { CaseTypeAttributeChips } from "@/views/OntologyDesignerApp/ConceptMetaView/CaseTypeAttributesList/CaseTypeAttributeChips";
import css from "@/views/OntologyDesignerApp/ConceptMetaView/CaseTypeAttributesList/CaseTypeAttributesList.module.css";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ReactNode } from "react";

type Attribute = NonNullable<Concept.T<"Full">["attributes"]>[number];

type Props = {
  attribute: Attribute;
  datasets: readonly Dataset.T[] | undefined;
};

function _getDatasetNameForAttribute({
  attribute,
  datasets,
}: {
  attribute: Attribute;
  datasets: readonly Dataset.T[] | undefined;
}): string | undefined {
  const mapping = attribute.mapping;
  if (mapping?.type !== "dataset_column") {
    return undefined;
  }
  return datasets?.find((dataset) => {
    return dataset.id === mapping.datasetId;
  })?.name;
}

/** Single attribute row inside `CaseTypeAttributesList`. */
export function CaseTypeAttributeRow({
  attribute,
  datasets,
}: Readonly<Props>): ReactNode {
  const sourceName = _getDatasetNameForAttribute({ attribute, datasets });

  return (
    <Group
      role="listitem"
      className={css.row}
      justify="space-between"
      wrap="nowrap"
      gap="md"
      align="flex-start"
    >
      <Stack gap={2} miw={0}>
        <Text fw={500} truncate>
          {attribute.name}
        </Text>
        {attribute.description ? (
          <Text size="sm" c="dimmed" lineClamp={2}>
            {attribute.description}
          </Text>
        ) : null}
      </Stack>
      <CaseTypeAttributeChips attribute={attribute} sourceName={sourceName} />
    </Group>
  );
}
