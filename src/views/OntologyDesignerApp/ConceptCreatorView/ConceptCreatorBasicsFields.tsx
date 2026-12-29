import { useLingui } from "@lingui/react/macro";
import { Checkbox, TextInput } from "@mantine/core";
import { FeatureFlag, isFlagEnabled } from "@/config/FeatureFlagConfig";
import type { ConceptFormType } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";

const IS_MANUAL_DATA_DISABLED = isFlagEnabled(FeatureFlag.DisableManualData);

type Props = {
  conceptForm: ConceptFormType;
  pluralConceptName: string;
};

/**
 * Name, description, and manual-creation inputs rendered in
 * `ConceptCreatorView`.
 */
export function ConceptCreatorBasicsFields({
  conceptForm,
  pluralConceptName,
}: Readonly<Props>): JSX.Element {
  const { t } = useLingui();

  return (
    <>
      <TextInput
        required
        label={t`Case type name`}
        placeholder={t`For example, County or Household`}
        {...conceptForm.getInputProps("name")}
      />
      <TextInput
        label={t`Description`}
        placeholder={t`What does this case type represent?`}
        {...conceptForm.getInputProps("description")}
      />
      {IS_MANUAL_DATA_DISABLED ? null : (
        <Checkbox
          label={t`Allow new ${pluralConceptName} to be created manually`}
          {...conceptForm.getInputProps("allowManualCreation", {
            type: "checkbox",
          })}
        />
      )}
    </>
  );
}
