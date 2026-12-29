import { useLingui } from "@lingui/react/macro";
import { useMemo, useState } from "react";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { useHasUnreadableDatasets } from "@/hooks/crosswalks/useHasUnreadableDatasets/useHasUnreadableDatasets";
import { compileCrosswalk } from "@/lib/crosswalks/compileCrosswalk/compileCrosswalk";
import { CombineBody } from "@/views/DataManagerApp/CrosswalkView/CombineStep/CombineBody";
import { CombineFooter } from "@/views/DataManagerApp/CrosswalkView/CombineStep/CombineFooter";
import { useCombineAccess } from "@/views/DataManagerApp/CrosswalkView/CombineStep/useCombineAccess/useCombineAccess";
import { useSaveCombinedDataset } from "@/views/DataManagerApp/CrosswalkView/CombineStep/useSaveCombinedDataset/useSaveCombinedDataset";
import { isCrosswalkDirty } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { CompileCrosswalkResult } from "@/lib/crosswalks/compileCrosswalk/compileCrosswalk";
import type { CombineAccess } from "@/views/DataManagerApp/CrosswalkView/CombineStep/useCombineAccess/useCombineAccess";
import type { CrosswalkStepProps } from "@/views/DataManagerApp/CrosswalkView/CrosswalkStepBody";
import type { CrosswalkFlow } from "@/views/DataManagerApp/CrosswalkView/useCrosswalkFlow/useCrosswalkFlow";
import type { ReactNode } from "react";

/** The crosswalk's existing combined dataset, as far as it has been read. */
type ExistingDataset = {
  /** Undefined when there is none, while it loads, or when it can't be read. */
  name: string | undefined;
  isLoading: boolean;
  /** Whether a combined dataset exists but could not be read. */
  isUnreadable: boolean;
};

function useExistingDataset(
  outputDatasetId: Dataset.Id | undefined,
): ExistingDataset {
  const [existing, isLoading] = DatasetClient.useGetById({
    id: outputDatasetId,
    useQueryOptions: { enabled: outputDatasetId !== undefined },
  });
  const isDefined = outputDatasetId !== undefined;
  return {
    name: existing?.name,
    isLoading: isDefined && isLoading,
    isUnreadable: isDefined && !isLoading && existing === undefined,
  };
}

/**
 * The access check, held at `checking` until the existing combined dataset
 * has been read: until then the name field holds the crosswalk's name, and
 * updating would rename the dataset to it. A combined dataset that can't be
 * read can't be updated either. A crosswalk with a dataset the user can't
 * open is denied too, and an unanswered lookup holds `checking`, since the
 * combine would otherwise leave that dataset out without a word.
 */
function useGuardedAccess({
  outputDatasetId,
  existing,
  hasUnreadableDatasets,
}: Readonly<{
  outputDatasetId: Dataset.Id | undefined;
  existing: ExistingDataset;
  hasUnreadableDatasets: boolean | undefined;
}>): CombineAccess {
  const access = useCombineAccess(outputDatasetId);
  if (access.status !== "allowed") {
    return access;
  }
  if (existing.isLoading || hasUnreadableDatasets === undefined) {
    return { status: "checking" };
  }
  if (hasUnreadableDatasets) {
    return { status: "denied", reason: "unreadable_datasets" };
  }
  return existing.isUnreadable
    ? { status: "denied", reason: "failed" }
    : access;
}

type UseDisabledReasonOptions = {
  result: CompileCrosswalkResult;
  access: CombineAccess;
  datasetName: string;
  existingName: string | undefined;
  hasOutputDataset: boolean;
};

/** Why the primary button cannot be used yet, or undefined. */
function useDisabledReason({
  result,
  access,
  datasetName,
  existingName,
  hasOutputDataset,
}: Readonly<UseDisabledReasonOptions>): string | undefined {
  const { t } = useLingui();
  if (result.status === "blocked") {
    return t`Fix the problems above to combine.`;
  }
  if (datasetName.trim() === "") {
    return t`Enter a name for the combined dataset.`;
  }
  if (access.status !== "denied") {
    return undefined;
  }
  switch (access.reason) {
    case "not_admin":
      return t`Only workspace admins can add datasets.`;
    case "dataset_limit":
      return t`Your plan's dataset limit is reached, so a new dataset can't be added.`;
    case "not_dataset_editor":
      return existingName === undefined
        ? t`You need edit access to the combined dataset to update it.`
        : t`You need edit access to ${existingName} to update it.`;
    case "unreadable_datasets":
      return hasOutputDataset
        ? t`This crosswalk includes a dataset you can't open, so only someone who can open every dataset can update the combined dataset.`
        : t`This crosswalk includes a dataset you can't open, so only someone who can open every dataset can create the combined dataset.`;
    case "failed":
      return existingName === undefined
        ? t`Avandar couldn't check your access to the combined dataset. Reload the page and try again.`
        : t`Avandar couldn't check your access to ${existingName}. Reload the page and try again.`;
  }
}

/**
 * Saving from step 3: the crosswalk first through `flow.saveLatest` when its
 * draft changed, so the crosswalk row always matches the SQL it produced,
 * then the combined dataset. A crosswalk save that did not go through
 * (offline, refused, or a second press) stops here. The flow has said why.
 */
function useCombineSave({
  flow,
  result,
  datasetName,
  outputDatasetId,
}: Readonly<{
  flow: CrosswalkFlow;
  result: CompileCrosswalkResult;
  datasetName: string;
  outputDatasetId: Dataset.Id | undefined;
}>): { save: () => Promise<void>; isSaving: boolean } {
  const [saveCombined, isSavingCombined] = useSaveCombinedDataset();
  const save = async (): Promise<void> => {
    if (result.status !== "ready") {
      return;
    }
    const { draft } = flow.state;
    if (isCrosswalkDirty(flow.state) && !(await flow.saveLatest())) {
      return;
    }
    await saveCombined({
      crosswalkId: draft.crosswalkId,
      outputDatasetId,
      result,
      datasetName,
    });
  };
  return { save, isSaving: flow.isSaving || isSavingCombined };
}

type UseCombineStateResult = {
  result: CompileCrosswalkResult;
  outputDatasetId: Dataset.Id | undefined;
  datasetName: string;
  setDatasetName: (datasetName: string) => void;
  access: CombineAccess;
  disabledReason: string | undefined;
};

/** What step 3 compiled, who may save it, and what it would be called. */
function useCombineState(
  props: Readonly<CrosswalkStepProps>,
): UseCombineStateResult {
  const { flow, catalog, crosswalk } = props;
  const { draft } = flow.state;
  const { datasetsById, entriesById } = catalog.context;
  // The crosswalk row knows a combined dataset created in this session, and
  // that it was deleted since. The draft only knows the one it was loaded
  // with, so it is the answer only while the row has not been read.
  const outputDatasetId = crosswalk
    ? crosswalk.outputDatasetId
    : draft.outputDatasetId;
  const result = useMemo(() => {
    return compileCrosswalk({ draft, datasetsById, entriesById });
  }, [draft, datasetsById, entriesById]);
  const existing = useExistingDataset(outputDatasetId);
  const [typedName, setDatasetName] = useState<string | undefined>(undefined);
  const datasetName = typedName ?? existing.name ?? draft.name;
  const hasUnreadableDatasets = useHasUnreadableDatasets(
    draft.isSaved ? draft.crosswalkId : undefined,
  );
  const access = useGuardedAccess({
    outputDatasetId,
    existing,
    hasUnreadableDatasets,
  });
  const disabledReason = useDisabledReason({
    result,
    access,
    datasetName,
    existingName: existing.name,
    hasOutputDataset: outputDatasetId !== undefined,
  });
  return {
    result,
    outputDatasetId,
    datasetName,
    setDatasetName,
    access,
    disabledReason,
  };
}

/**
 * Step 3, Create combined dataset (Update once it exists): the combined
 * dataset's settings, what the compile found, a preview of the stacked
 * rows, and the button that saves it, with the reason when it cannot.
 */
export function CombineStep(props: Readonly<CrosswalkStepProps>): ReactNode {
  const { t } = useLingui();
  const { flow } = props;
  const state = useCombineState(props);
  const { save, isSaving } = useCombineSave({
    flow,
    result: state.result,
    datasetName: state.datasetName,
    outputDatasetId: state.outputDatasetId,
  });
  return (
    <>
      <CombineBody
        flow={flow}
        context={props.catalog.context}
        result={state.result}
        datasetName={state.datasetName}
        onDatasetNameChange={state.setDatasetName}
      />
      <CombineFooter
        label={
          state.outputDatasetId
            ? t`Update combined dataset`
            : t`Create combined dataset`
        }
        disabledReason={state.disabledReason}
        isDisabled={
          state.disabledReason !== undefined ||
          state.access.status === "checking"
        }
        isSaving={isSaving}
        onBack={() => {
          void flow.goToStepSaving("map");
        }}
        onSave={() => {
          void save();
        }}
      />
    </>
  );
}
