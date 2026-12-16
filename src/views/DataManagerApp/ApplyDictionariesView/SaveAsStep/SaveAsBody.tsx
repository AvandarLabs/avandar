import { Trans } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { AppViewBody } from "@/components/layouts/AppView/AppViewBody/AppViewBody";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { AddedCodeConflictCallout } from "@/views/DataManagerApp/ApplyDictionariesView/AddedCodeConflictCallout";
import { SaveSummaryTable } from "@/views/DataManagerApp/ApplyDictionariesView/SaveAsStep/SaveSummaryTable";
import { SaveTargetSection } from "@/views/DataManagerApp/ApplyDictionariesView/SaveAsStep/SaveTargetSection";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { AddedCodeConflict } from "@/views/DataManagerApp/ApplyDictionariesView/applyInputs/applyInputs";
import type { ApplyLookups } from "@/views/DataManagerApp/ApplyDictionariesView/applyLookups";
import type { ApplyFlow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
  columns: readonly DatasetColumn.T[];
  existingBindings: readonly DictionaryBinding.T[];
  flow: ApplyFlow;
  lookups: ApplyLookups;
  summary: string;
  linkedDatasetName: string;
  isLinkedTarget: boolean;
  conflict: AddedCodeConflict | undefined;
};

/** Body of the converting Save as step: conflicts, save target, and summary. */
export function SaveAsBody(props: Readonly<Props>): ReactNode {
  const { dataset, flow } = props;
  const { state } = flow;
  return (
    <AppViewBody>
      <Stack gap="xl">
        <AddedCodeConflictCallout
          conflict={props.conflict}
          codeLists={props.lookups.codeLists}
        />
        <SaveTargetSection
          dataset={dataset}
          flow={flow}
          linkedDatasetName={props.linkedDatasetName}
        />
        <AppViewSection title={<Trans>Summary</Trans>} meta={props.summary}>
          <SaveSummaryTable
            datasetName={dataset.name}
            columns={props.columns}
            picks={state.picks}
            existingBindings={props.existingBindings}
            lookups={props.lookups}
            isLinkedTarget={props.isLinkedTarget}
          />
        </AppViewSection>
      </Stack>
    </AppViewBody>
  );
}
