import { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import { DescribeColumnsStep } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/DescribeColumnsStep";
import { LabelValuesStep } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/LabelValuesStep/LabelValuesStep";
import { hasValuesToMap } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/newDictionaryReducer/newDictionaryReducer";
import { ReviewColumnsStep } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/ReviewColumnsStep/ReviewColumnsStep";
import { SaveStep } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/SaveStep/SaveStep";
import type {
  NewDictionaryAction,
  NewDictionaryState,
} from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/newDictionaryReducer/newDictionaryReducer";
import type { NewDictionaryFlow } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useNewDictionaryFlow";
import type { ComponentProps, Dispatch, ReactNode } from "react";
import { prop } from "@avandar/utils";

type Props = {
  proposal: DictionaryProposal.T;
  state: NewDictionaryState;
  dispatch: Dispatch<NewDictionaryAction>;
  flow: NewDictionaryFlow;
  originDatasetName: string | undefined;
};

function _getLearnedFromNames(proposal: DictionaryProposal.T): string[] {
  const names = proposal.entries.flatMap((entry) => {
    return DictionaryProposal.getColumns(entry).map(prop("datasetName"));
  });
  return [...new Set(names)];
}

function _buildSaveStepProps(
  props: Readonly<Props>,
): ComponentProps<typeof SaveStep> {
  const { proposal, state, dispatch, flow, originDatasetName } = props;
  return {
    proposal,
    labels: state.labels,
    name: state.name,
    description: state.description,
    originDatasetName,
    learnedFromNames: _getLearnedFromNames(proposal),
    appliesNext: state.appliesNext,
    applyTargets: flow.applyTargets,
    isCreating: flow.isCreating,
    dispatch,
    onCreate: flow.createDictionary,
  };
}

function _buildDescribeStepProps(
  props: Readonly<Props>,
): ComponentProps<typeof DescribeColumnsStep> {
  const { proposal, dispatch, flow } = props;
  return {
    proposal,
    suggestionAvailability: flow.suggestionAvailability,
    hasValuesToMap: hasValuesToMap(proposal),
    statusByEntryKey: flow.descriptions.statusByEntryKey,
    isSuggesting: flow.descriptions.isSuggesting,
    progress: flow.descriptions.progress,
    dispatch,
    onSuggest: flow.descriptions.suggestDescriptions,
  };
}

/**
 * The step to show once the datasets are read: Review, Map values, Describe
 * columns, or Save.
 */
export function ProposalStepBody(props: Readonly<Props>): ReactNode {
  const { proposal, state, dispatch, flow, originDatasetName } = props;
  if (state.step === "label") {
    return (
      <LabelValuesStep
        proposal={proposal}
        labels={state.labels}
        selectedCodeListKey={state.selectedCodeListKey}
        suggestionAvailability={flow.suggestionAvailability}
        suggestingCodeListKey={flow.suggestingCodeListKey}
        getLabelsBlockReason={flow.getLabelsBlockReason}
        dispatch={dispatch}
        onSuggest={flow.suggestLabels}
      />
    );
  }
  if (state.step === "describe") {
    return <DescribeColumnsStep {..._buildDescribeStepProps(props)} />;
  }
  if (state.step === "save") {
    return <SaveStep {..._buildSaveStepProps(props)} />;
  }
  return (
    <ReviewColumnsStep
      proposal={proposal}
      originDatasetName={originDatasetName}
      meaningMatchStatus={flow.meaningMatchStatus}
      dispatch={dispatch}
    />
  );
}
