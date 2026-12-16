import { useForm } from "@avandar/ui/hooks";
import { isDefined, prop, propEq, setValue } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { isNotEmpty } from "@mantine/form";
import { useEffect, useRef } from "react";
import { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import {
  getDefaultConceptFormValues,
  makeDefaultDatasetColumnAttribute,
  withDefaultValueRule,
  withFieldDataTypes,
} from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import { createBucketColumnValidator } from "@/views/OntologyDesignerApp/ConceptCreatorView/createBucketColumnValidator/createBucketColumnValidator";
import { getStatusSetValueFromFormValues } from "@/views/OntologyDesignerApp/ConceptCreatorView/getStatusSetValueFromFormValues/getStatusSetValueFromFormValues";
import { keepKeyAndLabelFieldsSingle } from "@/views/OntologyDesignerApp/ConceptCreatorView/keepKeyAndLabelFieldsSingle/keepKeyAndLabelFieldsSingle";
import type {
  AttributeFormValues,
  ConceptFormSubmitValues,
  ConceptFormType,
  ConceptFormValues,
} from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";

function _buildIdentifierAttributes(
  values: ConceptFormValues,
): AttributeFormValues[] {
  return values.sourceDatasets
    .map(({ dataset, primaryKeyColumnId }) => {
      if (!primaryKeyColumnId) {
        return undefined;
      }
      const existing = values.datasetColumnAttributes.find(
        propEq("mappings.datasetColumn.datasetColumnId", primaryKeyColumnId),
      );
      if (existing) {
        return withDefaultValueRule(setValue(existing, "isIdentifier", true));
      }
      const datasetColumn = dataset.columns.find(
        propEq("id", primaryKeyColumnId),
      );
      if (!datasetColumn) {
        return undefined;
      }
      return makeDefaultDatasetColumnAttribute({
        conceptId: values.id,
        name: datasetColumn.name,
        dataset,
        datasetColumn,
        isIdentifier: true,
      });
    })
    .filter(isDefined);
}

function _transformConceptFormValues(
  values: ConceptFormValues,
): ConceptFormSubmitValues {
  const primaryKeyColumnIds = new Set(
    values.sourceDatasets.map(prop("primaryKeyColumnId")),
  );
  const identifierAttributes = _buildIdentifierAttributes(values);
  const nonIdentifierAttributes = values.datasetColumnAttributes.filter(
    (attribute) => {
      return (
        attribute.mappingType === "dataset_column" &&
        !primaryKeyColumnIds.has(
          attribute.mappings.datasetColumn.datasetColumnId,
        )
      );
    },
  );
  const allAttributes = nonIdentifierAttributes
    .concat(identifierAttributes)
    .concat(values.manualEntryAttributes)
    .map((attribute) => {
      return attribute.id === values.labelAttributeId
        ? setValue(attribute, "isLabel", true)
        : attribute;
    });
  return {
    ...values,
    attributes: withFieldDataTypes({
      attributes: keepKeyAndLabelFieldsSingle({
        attributes: allAttributes,
        labelAttributeId: values.labelAttributeId,
      }),
      sourceDatasets: values.sourceDatasets,
    }),
  };
}

function useDebouncedNameWatch({
  conceptForm,
  onDebouncedNameChange,
}: {
  conceptForm: ConceptFormType;
  onDebouncedNameChange: (name: string) => void;
}): void {
  const nameUpdateTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    return () => {
      if (nameUpdateTimeoutRef.current) {
        clearTimeout(nameUpdateTimeoutRef.current);
      }
    };
  }, []);

  conceptForm.useFieldWatch("name", ({ value }) => {
    if (nameUpdateTimeoutRef.current) {
      clearTimeout(nameUpdateTimeoutRef.current);
    }
    nameUpdateTimeoutRef.current = setTimeout(() => {
      onDebouncedNameChange(value);
    }, 150);
  });
}

/**
 * Creates the uncontrolled case-type creator form with validation, submit
 * transformation, and debounced name syncing into `ConceptCreatorStore`.
 */
export function useConceptCreatorForm(
  onDebouncedNameChange: (name: string) => void,
): ConceptFormType {
  const { t } = useLingui();
  const conceptForm: ConceptFormType = useForm({
    mode: "uncontrolled",
    initialValues: getDefaultConceptFormValues(),
    validate: {
      labelAttributeId: isNotEmpty(t`Title field is required`),
      sourceDatasets: {
        primaryKeyColumnId: isNotEmpty(t`ID field is required`),
      },
      manualEntryAttributes: {
        name: (name: string) => {
          return ConceptStatus.isReservedAttributeName(name)
            ? t`Every case type already has a status. Choose another name.`
            : null;
        },
      },
      datasetColumnAttributes: {
        bucketGrain: createBucketColumnValidator(
          t`Choose the date column for this field`,
        ),
      },
      statuses: (statuses, values) => {
        const issues = ConceptStatus.findSetIssues({
          value: getStatusSetValueFromFormValues({
            statuses,
            defaultStatusId: values.defaultStatusId,
          }),
        });
        return issues.length > 0
          ? t`Fix the statuses above before you create this case type.`
          : null;
      },
    },
    transformValues: _transformConceptFormValues,
  });

  useDebouncedNameWatch({ conceptForm, onDebouncedNameChange });

  return conceptForm;
}
