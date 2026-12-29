import { makeSelectOptions, Select } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { useMemo } from "react";
import type { ConceptFormType } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";

type Props = {
  conceptForm: ConceptFormType;
  singularConceptName: string;
};

/**
 * Picks which of the case type's fields names each record. It offers every
 * field `ConceptCreatorView` has so far, under the field's current name.
 */
export function ConceptTitleFieldSelect({
  conceptForm,
  singularConceptName,
}: Readonly<Props>): JSX.Element {
  const { t } = useLingui();
  const datasetColumnAttributes = conceptForm.useWatchValue(
    "datasetColumnAttributes",
  );
  const manualEntryAttributes = conceptForm.useWatchValue(
    "manualEntryAttributes",
  );
  const titleFieldOptions = useMemo(() => {
    return makeSelectOptions(
      datasetColumnAttributes.concat(manualEntryAttributes),
      { valueKey: "id", labelKey: "name" },
    );
  }, [datasetColumnAttributes, manualEntryAttributes]);

  return (
    <Select
      required
      data={titleFieldOptions}
      placeholder={
        titleFieldOptions.length > 0
          ? t`Select a field`
          : t`No fields have been configured yet`
      }
      label={t`What field should be used as a ${singularConceptName}'s name?`}
      {...conceptForm.getInputProps("labelAttributeId")}
    />
  );
}
