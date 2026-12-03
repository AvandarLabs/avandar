import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Fieldset, Stack, Text } from "@mantine/core";
import { makeDefaultManualEntryAttribute } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import { ManualEntryAttributeRow } from "@/views/OntologyDesignerApp/ConceptCreatorView/ManualEntryAttributesBlock/ManualEntryAttributeRow";
import type { ConceptId } from "$/models/ontology/Concept/Concept.types";
import type { ConceptFormValues } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { FormType } from "@avandar/ui/hooks";

type Props = {
  conceptForm: FormType<ConceptFormValues>;
  conceptId: ConceptId;
};

/** Manages manually entered fields in `ConceptCreatorView`. */
export function ManualEntryAttributesBlock({
  conceptForm,
  conceptId,
}: Props): JSX.Element {
  const { t } = useLingui();
  const { manualEntryAttributes } = conceptForm.getValues();

  return (
    <Fieldset legend={t`Fields to be manually entered`}>
      <Stack>
        {conceptForm.errors.attributes ? (
          <Text c="danger">{conceptForm.errors.attributes}</Text>
        ) : manualEntryAttributes.length === 0 ? (
          <Text c="neutral.6">
            <Trans>No fields have been added</Trans>
          </Text>
        ) : (
          manualEntryAttributes.map((attribute, idx) => {
            return (
              <ManualEntryAttributeRow
                key={attribute.id}
                conceptForm={conceptForm}
                attribute={attribute}
                index={idx}
              />
            );
          })
        )}

        <Button
          onClick={() => {
            conceptForm.insertListItem(
              "manualEntryAttributes",
              makeDefaultManualEntryAttribute({
                conceptId,
                name: t`New field`,
              }),
            );
            conceptForm.clearFieldError("attributes");
          }}
        >
          <Trans>Add field</Trans>
        </Button>
      </Stack>
    </Fieldset>
  );
}
