import { Trans } from "@lingui/react/macro";
import { Badge, Group, Text } from "@mantine/core";
import css from "@/views/OntologyDesignerApp/ConceptMetaView/CaseTypeAttributesList/CaseTypeAttributesList.module.css";
import { CaseTypeValueShapeBadge } from "@/views/OntologyDesignerApp/ConceptMetaView/CaseTypeAttributesList/CaseTypeValueShapeBadge";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ReactNode } from "react";

type Attribute = NonNullable<Concept.T<"Full">["attributes"]>[number];

type Props = {
  attribute: Attribute;
  sourceName: string | undefined;
};

/**
 * Metadata chips (ID, Name, value shape, source) rendered by
 * `CaseTypeAttributeRow`.
 */
export function CaseTypeAttributeChips({
  attribute,
  sourceName,
}: Readonly<Props>): ReactNode {
  return (
    <Group gap="xs" wrap="nowrap">
      {attribute.isIdentifier ? (
        <Badge variant="light" color="neutral" size="sm">
          <Trans>ID</Trans>
        </Badge>
      ) : null}
      {attribute.isLabel ? (
        <Badge variant="light" color="primary" size="sm">
          <Trans>Name</Trans>
        </Badge>
      ) : null}
      <CaseTypeValueShapeBadge attribute={attribute} />
      {sourceName ? (
        <Text className={css.source} lineClamp={1}>
          {sourceName}
        </Text>
      ) : attribute.mappingType === "dataset_column" ? (
        <Badge variant="light" color="neutral" size="sm">
          <Trans>Dataset</Trans>
        </Badge>
      ) : (
        <Badge variant="light" color="neutral" size="sm">
          <Trans>Entered manually</Trans>
        </Badge>
      )}
    </Group>
  );
}
