import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { CaseTypeAttributesList } from "@/views/OntologyDesignerApp/ConceptMetaView/CaseTypeAttributesList/CaseTypeAttributesList";
import { CaseTypeStatusesSection } from "@/views/OntologyDesignerApp/ConceptMetaView/CaseTypeStatusesSection";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ReactNode } from "react";

type Props = {
  concept: Concept.T;
  fullConcept: Concept.T<"Full">;
  attributeCount: number | undefined;
};

/**
 * Description, attributes, and statuses sections rendered in
 * `ConceptMetaView`.
 */
export function CaseTypeMetaSections({
  concept,
  fullConcept,
  attributeCount,
}: Readonly<Props>): ReactNode {
  return (
    <Stack gap="xl">
      {concept.description ? (
        <AppViewSection title={<Trans>Description</Trans>}>
          <Text maw="72ch">{concept.description}</Text>
        </AppViewSection>
      ) : null}
      <AppViewSection title={<Trans>Attributes</Trans>} meta={attributeCount}>
        <CaseTypeAttributesList
          attributes={fullConcept.attributes}
          datasets={fullConcept.datasets}
        />
      </AppViewSection>
      <CaseTypeStatusesSection concept={concept} />
    </Stack>
  );
}
