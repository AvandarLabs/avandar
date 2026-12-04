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
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptFormType } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { ComboboxItem } from "@mantine/core";
import type { FormEvent } from "react";

type ConceptCreatorState = {
  conceptForm: ConceptFormType;
  conceptId: Concept.Id;
  conceptName: string;
  singularConceptName: string;
  basicsFieldsProps: {
    conceptForm: ConceptFormType;
    pluralConceptName: string;
  };
  possibleLabelAttributes: ComboboxItem[];
  hasAttributes: boolean;
  isPending: boolean;
  onSubmit: (event?: FormEvent<HTMLFormElement>) => void;
};

function useConceptCreatorState(): ConceptCreatorState {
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
    basicsFieldsProps: { conceptForm, pluralConceptName },
    possibleLabelAttributes,
    hasAttributes: attributes.length > 0,
    isPending,
    onSubmit,
  };
}

/** Form view for creating a new case type, its fields, and its statuses. */
export function ConceptCreatorView(): JSX.Element {
  const { t } = useLingui();
  const { singularConceptName, ...state } = useConceptCreatorState();

  return (
    <Container className={css.page} pt="xxl" px="lg">
      <Stack gap="lg">
        <ConceptCreatorHeader />
        <Divider />
        <Box className={css.panel}>
          <form onSubmit={state.onSubmit}>
            <Stack gap="md">
              <ConceptCreatorBasicsFields {...state.basicsFieldsProps} />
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
                placeholder={
                  state.hasAttributes
                    ? t`Select a field`
                    : t`No fields have been configured yet`
                }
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
