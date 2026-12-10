import { matchLiteral } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { ValuePickerRule } from "$/models/ontology/ValuePickerRule/ValuePickerRule";
import { ConceptCreatorStore } from "@/views/OntologyDesignerApp/ConceptCreatorView/ConceptCreatorStore/index";
import type { ConceptFormValues } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { FormType } from "@avandar/ui/hooks";

type Props = {
  conceptForm: FormType<ConceptFormValues>;
  attributeIdx: number;
  attributeName: string;
  /** The type of the dataset column this field reads. */
  columnDataType: AvaDataType.T;
  /**
   * Whether the field's column is the ID column of its dataset. An ID field
   * never reduces its rows, so its rule is locked to the default.
   */
  isIdentifierColumn: boolean;
  /** Whether the field keeps one value per period, which the label says. */
  isPerPeriod: boolean;
};

/**
 * Returns the localized value-picker rule options the column's type allows.
 * On a text column `max` and `min` compare alphabetically, ignoring case and
 * accents. They are named for that rather than "maximum" and "minimum", which
 * would suggest "10" beats "9".
 */
function useValuePickerOptions(
  columnDataType: AvaDataType.T,
): ReadonlyArray<{ value: ValuePickerRule.T; label: string }> {
  const { t } = useLingui();
  const isText = AvaDataType.isText(columnDataType);
  const maxLabel = isText
    ? t`Choose the value that comes last alphabetically`
    : t`Choose the maximum value`;
  const minLabel = isText
    ? t`Choose the value that comes first alphabetically`
    : t`Choose the minimum value`;
  return ValuePickerRule.getAllowedRuleTypes({ columnDataType }).map(
    (ruleType) => {
      return {
        value: ruleType,
        label: matchLiteral(ruleType, {
          most_frequent: t`Choose the most frequent value`,
          first: t`Choose the first value we see`,
          sum: t`Get a sum of the values`,
          avg: t`Get an average of the values`,
          count: t`Get a count of how many values there are`,
          max: maxLabel,
          min: minLabel,
        }),
      };
    },
  );
}

/**
 * The select for which value to keep when several rows share one case, or
 * one period of a per-period field. The dataset's ID column never reduces
 * its rows, so its select is locked to the default rule and a note says why.
 */
export function ValueRuleField({
  conceptForm,
  attributeIdx,
  attributeName,
  columnDataType,
  isIdentifierColumn,
  isPerPeriod,
}: Readonly<Props>): JSX.Element {
  const { t } = useLingui();
  const [state] = ConceptCreatorStore.useContext();
  const valuePickerOptions = useValuePickerOptions(columnDataType);
  const [mappingKeys, mappingInputProps] = conceptForm.keysAndProps(
    `datasetColumnAttributes.${attributeIdx}.mappings.datasetColumn`,
    ["valuePickerRuleType"],
  );

  return (
    <Select
      key={mappingKeys.valuePickerRuleType}
      data={valuePickerOptions}
      label={
        isPerPeriod
          ? t`In each period, if there are multiple ${attributeName} values, then...`
          : t`If there are multiple ${attributeName} values for one ${state.singularConceptName}, then...`
      }
      description={
        isIdentifierColumn ? t`ID fields keep their value as is.` : undefined
      }
      placeholder={t`Select rule (e.g. most frequent)`}
      {...mappingInputProps.valuePickerRuleType()}
      // A select bound to the form shows the form's value and ignores a
      // `value` prop, so the locked select drops the binding to show the
      // default rule instead.
      {...(isIdentifierColumn
        ? {
            value: ValuePickerRule.DEFAULT_RULE_TYPE,
            onChange: undefined,
            disabled: true,
          }
        : {})}
    />
  );
}
