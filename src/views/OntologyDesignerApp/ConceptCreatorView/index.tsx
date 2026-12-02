import { makeSelectOptions, Select } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Box, Button, Container, Divider, Stack } from "@mantine/core";
import { useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { ConceptCreatorBasicsFields } from "@/views/OntologyDesignerApp/ConceptCreatorView/ConceptCreatorBasicsFields";
import { ConceptCreatorDataSources } from "@/views/OntologyDesignerApp/ConceptCreatorView/ConceptCreatorDataSources";
import { ConceptCreatorHeader } from "@/views/OntologyDesignerApp/ConceptCreatorView/ConceptCreatorHeader";
import { ConceptCreatorStore } from "@/views/OntologyDesignerApp/ConceptCreatorView/ConceptCreatorStore/index";
import css from "@/views/OntologyDesignerApp/ConceptCreatorView/ConceptCreatorView.module.css";
import { ConceptStatusesFieldset } from "@/views/OntologyDesignerApp/ConceptCreatorView/ConceptStatusesFieldset/ConceptStatusesFieldset";
import { useConceptCreatorForm } from "@/views/OntologyDesignerApp/ConceptCreatorView/useConceptCreatorForm";
import { useSubmitConceptCreatorForm } from "@/views/OntologyDesignerApp/ConceptCreatorView/useSubmitConceptCreatorForm";

function useLabelPlaceholder(hasAttributes: boolean): string {
  const { t } = useLingui();
  return hasAttributes
    ? t`Select a field`
    : t`No fields have been configured yet`;
}

function useConceptCreatorState() {
  const [{ conceptName, singularConceptName, pluralConceptName }, dispatch] =
    ConceptCreatorStore.useContext();
  const navigate = useNavigate();
  const workspace = useCurrentWorkspace();
  const [sendConceptForm, isPending] = useSubmitConceptCreatorForm();
  const conceptForm = useConceptCreatorForm(dispatch.setConceptName);
  const {
    id: conceptId,
    datasetColumnAttributes,
    manualEntryAttributes,
  } = conceptForm.getValues();
  const { attributes } = conceptForm.getTransformedValues();
  const possibleLabelAttributes = useMemo(() => {
    return makeSelectOptions(
      datasetColumnAttributes.concat(manualEntryAttributes),
      { valueKey: "id", labelKey: "name" },
    );
  }, [datasetColumnAttributes, manualEntryAttributes]);
  const onSubmit = conceptForm.onSubmit((values) => {
    return sendConceptForm(values, {
      onSuccess: () => {
        navigate(
          AppLinks.ontologyDesignerConceptView({
            workspaceSlug: workspace.slug,
            conceptId,
            conceptName,
          }),
        );
      },
    });
  });

  return {
    conceptForm,
    conceptId,
    conceptName,
    singularConceptName,
    pluralConceptName,
    possibleLabelAttributes,
    labelPlaceholder: useLabelPlaceholder(attributes.length > 0),
    isPending,
    onSubmit,
  };
}

/** Form view for creating a new case type, its fields, and its statuses. */
export function ConceptCreatorView(): JSX.Element {
  const { t } = useLingui();
  const state = useConceptCreatorState();
  const { singularConceptName } = state;

  return (
    <Container className={css.page} pt="xxl" px="lg">
      <Stack gap="lg">
        <ConceptCreatorHeader />
        <Divider />
        <Box className={css.panel}>
          <form onSubmit={state.onSubmit}>
            <Stack gap="md">
              <ConceptCreatorBasicsFields
                conceptForm={state.conceptForm}
                pluralConceptName={state.pluralConceptName}
              />
              <ConceptCreatorDataSources
                conceptForm={state.conceptForm}
                conceptId={state.conceptId}
                conceptName={state.conceptName}
                singularConceptName={singularConceptName}
              />
              <Select
                key={state.conceptForm.key("labelAttributeId")}
                required
                data={state.possibleLabelAttributes}
                placeholder={state.labelPlaceholder}
                label={t`What field should be used as a ${singularConceptName}'s name?`}
                {...state.conceptForm.getInputProps("labelAttributeId")}
              />
              <ConceptStatusesFieldset conceptForm={state.conceptForm} />
              <Box>
                <Button type="submit" loading={state.isPending}>
                  <Trans>Create case type</Trans>
                </Button>
              </Box>
            </Stack>
          </form>
        </Box>
      </Stack>
    </Container>
  );
}
