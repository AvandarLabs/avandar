import { Trans, useLingui } from "@lingui/react/macro";
import { Fieldset, Stack, Text } from "@mantine/core";
import { DatasetColumnTransferPanel } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/DatasetColumnTransferPanel";
import { DatasetJoinSection } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/DatasetJoinSection";
import { useDatasetColumnAttributesState } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/useDatasetColumnAttributesState";
import type { ConceptId } from "$/models/ontology/Concept/Concept.types";
import type { ConceptFormType } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";

type Props = {
  conceptForm: ConceptFormType;
  conceptId: ConceptId;
  conceptName: string;
};

/**
 * Selects dataset columns, configures their attribute mappings, and sets
 * join keys.
 */
export function DatasetColumnAttributesBlock({
  conceptForm,
  conceptId,
  conceptName,
}: Props): JSX.Element {
  const { t } = useLingui();
  const state = useDatasetColumnAttributesState(conceptForm, conceptId);

  return (
    <Fieldset legend={t`Fields that come from datasets`}>
      <Stack>
        <Stack gap="xs">
          <Text fw={500}>
            <Trans>Select the columns you want in this {conceptName}</Trans>
          </Text>
          <Text c="dimmed" size="sm">
            <Trans>
              A {conceptName} can include columns from different datasets.
              Choose which columns to add as fields.
            </Trans>
          </Text>
        </Stack>
        <DatasetColumnTransferPanel
          conceptForm={conceptForm}
          conceptName={conceptName}
          state={state}
        />
        <DatasetJoinSection
          conceptForm={conceptForm}
          conceptName={conceptName}
          sourceDatasetCount={state.sourceDatasets.length}
          hasAddedAttributes={state.addedAttributes.length > 0}
        />
      </Stack>
    </Fieldset>
  );
}
