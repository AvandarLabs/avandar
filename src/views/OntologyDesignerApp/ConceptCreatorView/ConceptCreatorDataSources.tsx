import { Trans, useLingui } from "@lingui/react/macro";
import { Switch, Text } from "@mantine/core";
import { useState } from "react";
import { FeatureFlag, isFlagEnabled } from "@/config/FeatureFlagConfig";
import { makeDefaultManualEntryAttribute } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import { DatasetColumnAttributesBlock } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/index";
import { ManualEntryAttributesBlock } from "@/views/OntologyDesignerApp/ConceptCreatorView/ManualEntryAttributesBlock/ManualEntryAttributesBlock";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptFormType } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";

const IS_MANUAL_DATA_DISABLED = isFlagEnabled(FeatureFlag.DisableManualData);

type Props = {
  conceptForm: ConceptFormType;
  conceptId: Concept.Id;
  conceptName: string;
  singularConceptName: string;
};

type ManualEntryToggleState = {
  allowManualEntryAttributes: boolean;
  onToggleManualEntry: (isChecked: boolean) => void;
};

function useManualEntryToggle({
  conceptForm,
  conceptId,
}: {
  conceptForm: ConceptFormType;
  conceptId: Concept.Id;
}): ManualEntryToggleState {
  const { t } = useLingui();
  const [allowManualEntryAttributes, setAllowManualEntryAttributes] =
    useState(false);

  const onToggleManualEntry = (isChecked: boolean) => {
    setAllowManualEntryAttributes(isChecked);
    if (!isChecked) {
      conceptForm.setFieldValue("manualEntryAttributes", []);
    }
    if (
      isChecked &&
      conceptForm.getValues().manualEntryAttributes.length === 0
    ) {
      conceptForm.insertListItem(
        "manualEntryAttributes",
        makeDefaultManualEntryAttribute({ conceptId, name: t`New field` }),
      );
    }
  };

  return { allowManualEntryAttributes, onToggleManualEntry };
}

/**
 * Dataset and manual-entry field toggles and blocks inside
 * `ConceptCreatorView`.
 */
export function ConceptCreatorDataSources(props: Readonly<Props>): JSX.Element {
  const { conceptForm, conceptId, conceptName, singularConceptName } = props;
  const { t } = useLingui();
  const [allowDatasetAttributes, setAllowDatasetAttributes] = useState(false);
  const { allowManualEntryAttributes, onToggleManualEntry } =
    useManualEntryToggle({ conceptForm, conceptId });

  return (
    <>
      <Text>
        <Trans>
          Tell us about where the {singularConceptName} data should come from...
        </Trans>
      </Text>
      <Switch
        label={t`Some data should come from existing datasets`}
        checked={allowDatasetAttributes}
        onChange={(event) => {
          setAllowDatasetAttributes(event.currentTarget.checked);
        }}
      />
      {allowDatasetAttributes ? (
        <DatasetColumnAttributesBlock
          conceptId={conceptId}
          conceptForm={conceptForm}
          conceptName={conceptName.trim() || t`record`}
        />
      ) : null}
      {IS_MANUAL_DATA_DISABLED ? null : (
        <Switch
          label={t`Some data should be manually entered`}
          checked={allowManualEntryAttributes}
          onChange={(event) => {
            onToggleManualEntry(event.currentTarget.checked);
          }}
        />
      )}
      {allowManualEntryAttributes ? (
        <ManualEntryAttributesBlock
          conceptId={conceptId}
          conceptForm={conceptForm}
        />
      ) : null}
    </>
  );
}
