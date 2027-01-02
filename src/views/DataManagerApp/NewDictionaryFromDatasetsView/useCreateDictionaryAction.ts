import { useEffect, useRef } from "react";
import { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";
import { useCreateDictionary } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useCreateDictionary";
import type { UserProfile } from "$/models/User/UserProfile";
import type { NewDictionaryState } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/newDictionaryReducer/newDictionaryReducer";
import type { CreateDictionaryVariables } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useCreateDictionary";
import type { NewDictionarySources } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useNewDictionarySources";
import type { ApplyTarget } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useOpenAfterCreate";
import type { RefObject } from "react";

/** The read datasets: the one that opened the flow, or the picked ones. */
function _getApplyTargets({
  state,
  sources,
}: {
  state: NewDictionaryState;
  sources: Readonly<NewDictionarySources>;
}): ApplyTarget[] {
  if (!state.proposal) {
    return [];
  }
  const readIds = DictionaryProposal.getDatasetIds(state.proposal);
  const orderedIds = state.originDatasetId
    ? [state.originDatasetId]
    : state.pickedDatasetIds;
  return orderedIds.flatMap((datasetId) => {
    const dataset = sources.datasets.find((current) => {
      return current.id === datasetId;
    });
    return dataset && readIds.includes(datasetId)
      ? [{ datasetId, name: dataset.name }]
      : [];
  });
}

type MakeCreateDictionaryOptions = {
  state: NewDictionaryState;
  userProfile: UserProfile.T | undefined;
  applyTargets: readonly ApplyTarget[];
  create: (variables: CreateDictionaryVariables) => void;
  isCreatingRef: RefObject<boolean>;
};

function _makeCreateDictionary(
  options: Readonly<MakeCreateDictionaryOptions>,
): () => void {
  const { state, userProfile, create, isCreatingRef } = options;
  return () => {
    // A second press before the first save re-renders the button is ignored.
    if (!userProfile || !state.proposal || isCreatingRef.current) {
      return;
    }
    isCreatingRef.current = true;
    create({
      owner: userProfile,
      name: state.name.trim(),
      description: state.description.trim(),
      datasetIds: DictionaryProposal.getDatasetIds(state.proposal),
      draft: DictionaryProposal.toDraft({
        proposal: state.proposal,
        labels: state.labels,
      }),
      applyNext: state.appliesNext ? options.applyTargets : [],
    });
  };
}

/**
 * Builds the create-dictionary callback, pending state, and apply targets for
 * `useNewDictionaryFlow`.
 */
export function useCreateDictionaryAction({
  state,
  sources,
}: Readonly<{
  state: NewDictionaryState;
  sources: Readonly<NewDictionarySources>;
}>): {
  createDictionary: () => void;
  isCreating: boolean;
  applyTargets: readonly ApplyTarget[];
} {
  const [userProfile] = useCurrentUserProfile();
  const [create, isCreating] = useCreateDictionary();
  const applyTargets = _getApplyTargets({ state, sources });
  const isCreatingRef = useRef(false);
  useEffect(
    function resetCreatingGuard() {
      if (!isCreating) {
        isCreatingRef.current = false;
      }
    },
    [isCreating],
  );
  return {
    createDictionary: _makeCreateDictionary({
      state,
      userProfile,
      applyTargets,
      create,
      isCreatingRef,
    }),
    isCreating,
    applyTargets,
  };
}
