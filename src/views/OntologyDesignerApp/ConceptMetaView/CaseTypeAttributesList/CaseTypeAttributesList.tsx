import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { CaseTypeAttributeRow } from "@/views/OntologyDesignerApp/ConceptMetaView/CaseTypeAttributesList/CaseTypeAttributeRow";
import css from "@/views/OntologyDesignerApp/ConceptMetaView/CaseTypeAttributesList/CaseTypeAttributesList.module.css";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ReactNode } from "react";

type Attribute = NonNullable<Concept.T<"Full">["attributes"]>[number];

type Props = {
  attributes: readonly Attribute[] | undefined;
  datasets?: readonly Dataset.T[];
};

/**
 * Renders a case type's attributes as readable rows, or an empty state.
 * Use it, for example, to show attributes in a case type details view.
 */
export function CaseTypeAttributesList({
  attributes,
  datasets,
}: Props): ReactNode {
  if (!attributes || attributes.length === 0) {
    return (
      <Text c="dimmed" size="sm">
        <Trans>No attributes yet</Trans>
      </Text>
    );
  }

  return (
    <Stack gap={0} className={css.list} role="list">
      {attributes.map((attribute) => {
        return (
          <CaseTypeAttributeRow
            key={attribute.id}
            attribute={attribute}
            datasets={datasets}
          />
        );
      })}
    </Stack>
  );
}
