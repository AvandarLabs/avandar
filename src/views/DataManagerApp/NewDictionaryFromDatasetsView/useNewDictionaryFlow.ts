import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import { uuid } from "$/lib/uuid";
import { useIsMounted } from "@/lib/hooks/state/useIsMounted";
import { notifyError } from "@/utils/notifications/notify";
import { isSameDatasetSet } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/newDictionaryReducer/newDictionaryReducer";
import { useCreateDictionaryAction } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useCreateDictionaryAction";
import { useDictionarySuggestions } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useDictionarySuggestions/useDictionarySuggestions";
import { useMeaningMatches } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useMeaningMatches";
import { useReadDatasets } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useReadDatasets";
import { useSuggestDescriptions } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useSuggestDescriptions";
import { useSuggestLabels } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useSuggestLabels";
import type { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LabelsBlockReason } from "@/lib/dataDictionaries/DictionarySuggestions/DictionarySuggestions";
import type {
  NewDictionaryAction,
  NewDictionaryState,
  ProposalReadId,
} from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/newDictionaryReducer/newDictionaryReducer";
import type { DictionarySuggestionAvailability } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useDictionarySuggestions/useDictionarySuggestions";
import type { MeaningMatchStatus } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useMeaningMatches";
import type { NewDictionarySources } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useNewDictionarySources";
import type { ApplyTarget } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useOpenAfterCreate";
import type { ReadableDataset } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useReadDatasets";
import type { SuggestDescriptions } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/useSuggestDescriptions";
import type { Dispatch, RefObject } from "react";

/** What the create flow's steps can do beyond changing its state. */
export type NewDictionaryFlow = {
  suggestionAvailability: DictionarySuggestionAvailability;
  readPickedDatasets: () => void;
  isReading: boolean;
  meaningMatchStatus: MeaningMatchStatus;
  suggestLabels: (codeList: DictionaryProposal.CodeList) => void;
  getLabelsBlockReason: (
    codeList: DictionaryProposal.CodeList,
  ) => LabelsBlockReason | undefined;
  suggestingCodeListKey: string | undefined;
  /** Asks for entry descriptions, for the Describe columns step. */
  descriptions: SuggestDescriptions;
  createDictionary: () => void;
  isCreating: boolean;
  /**
   * The datasets the dictionary is learned from, the one that opened the
   * flow or else the first picked first. Saving can go on to apply it.
   */
  applyTargets: readonly ApplyTarget[];
};

type FlowOptions = {
  state: NewDictionaryState;
  dispatch: Dispatch<NewDictionaryAction>;
  sources: NewDictionarySources;
};

function _getReadableDatasets({
  sources,
  datasetIds,
}: {
  sources: Readonly<NewDictionarySources>;
  datasetIds: readonly Dataset.Id[];
}): ReadableDataset[] {
  return datasetIds.flatMap((datasetId) => {
    const dataset = sources.datasets.find((current) => {
      return current.id === datasetId;
    });
    const columns = sources.columnsByDatasetId.get(datasetId) ?? [];
    return dataset ? [{ dataset, columns }] : [];
  });
}

type ReadOptions = Readonly<
  FlowOptions & { suggestions: ReturnType<typeof useDictionarySuggestions> }
>;

type DispatchReadAndFindMatchesOptions = ReadOptions & {
  proposal: DictionaryProposal.T;
  datasets: readonly ReadableDataset[];
  isMountedRef: RefObject<boolean>;
  latestStateRef: RefObject<NewDictionaryState>;
  formatDefaultName: (firstName: string) => string;
  findMatches: (proposal: DictionaryProposal.T, readId: ProposalReadId) => void;
};

/**
 * Dispatches a finished read and, when the suggestion model is available,
 * asks it for meaning matches. A read that finishes after the user left the
 * flow, or for datasets that are no longer the picked ones, does nothing.
 */
function _dispatchReadAndFindMatches(
  options: Readonly<DispatchReadAndFindMatchesOptions>,
): void {
  const { dispatch, suggestions, proposal, datasets, isMountedRef } = options;
  if (!isMountedRef.current) {
    return;
  }
  const readableDatasetIds = _getReadableDatasetIds(datasets);
  const isSameSet = isSameDatasetSet(
    options.latestStateRef.current.pickedDatasetIds,
    readableDatasetIds,
  );
  if (!isSameSet) {
    return;
  }
  const readId = uuid<ProposalReadId>();
  dispatch({
    type: "datasets_read",
    proposal,
    datasetIds: readableDatasetIds,
    readId,
    defaultName: options.formatDefaultName(datasets[0]?.dataset.name ?? ""),
  });
  const { availability } = suggestions;
  if (availability === "online" || availability === "on_device") {
    options.findMatches(proposal, readId);
  }
}

function _getReadableDatasetIds(
  datasets: readonly ReadableDataset[],
): Dataset.Id[] {
  return datasets.map(({ dataset }) => {
    return dataset.id;
  });
}

function useLatestStateRef(
  state: NewDictionaryState,
): RefObject<NewDictionaryState> {
  const latestStateRef = useRef(state);
  useEffect(
    function syncLatestState() {
      latestStateRef.current = state;
    },
    [state],
  );
  return latestStateRef;
}

/**
 * Reads datasets and, once they are read, asks the suggestion model which
 * of their columns mean the same thing. Online, the first such request opens
 * the consent prompt; after a no it is not sent.
 */
function useReadWithMatches(options: ReadOptions): {
  read: (datasets: readonly ReadableDataset[]) => void;
  isReading: boolean;
  meaningMatchStatus: MeaningMatchStatus;
} {
  const { state, dispatch, suggestions } = options;
  const { t } = useLingui();
  const isMountedRef = useIsMounted();
  const latestStateRef = useLatestStateRef(state);
  const matches = useMeaningMatches({
    requestReply: suggestions.requestReply,
    model: suggestions.model,
    onFound: (found, _proposal, readId) => {
      if (isMountedRef.current) {
        dispatch({ type: "meaning_matches_found", matches: found, readId });
      }
    },
  });
  const [read, isReading] = useReadDatasets({
    onRead: (proposal, datasets) => {
      _dispatchReadAndFindMatches({
        ...options,
        proposal,
        datasets,
        isMountedRef,
        latestStateRef,
        formatDefaultName: (firstName) => {
          return t`${firstName} values`;
        },
        findMatches: matches.findMatches,
      });
    },
    onFailed: (datasets) => {
      if (isMountedRef.current) {
        dispatch({
          type: "read_failed",
          datasetIds: _getReadableDatasetIds(datasets),
        });
      }
    },
  });
  return { read, isReading, meaningMatchStatus: matches.status };
}

/**
 * Reads the dataset whose menu opened the flow, once its columns load. When
 * the dataset cannot be found, for example because it was deleted or the user
 * has no access to it, the flow starts at Pick with a notice instead.
 */
function useReadOriginDataset(
  options: Readonly<{
    state: NewDictionaryState;
    dispatch: Dispatch<NewDictionaryAction>;
    sources: NewDictionarySources;
    read: (datasets: readonly ReadableDataset[]) => void;
  }>,
): void {
  const { state, dispatch, sources, read } = options;
  const { t } = useLingui();
  const hasStarted = useRef(false);
  const { originDatasetId, proposal } = state;
  useEffect(
    function readOriginDataset() {
      if (
        hasStarted.current ||
        !originDatasetId ||
        proposal ||
        sources.isLoading
      ) {
        return;
      }
      hasStarted.current = true;
      const readable = _getReadableDatasets({
        sources,
        datasetIds: [originDatasetId],
      });
      if (readable.length === 0) {
        dispatch({ type: "origin_dataset_unavailable" });
        notifyError(
          t`This dataset is no longer available. Pick the datasets to learn from.`,
        );
        return;
      }
      read(readable);
    },
    [originDatasetId, proposal, sources, read, dispatch, t],
  );
}

/**
 * The Read datasets action: reads the picked datasets that can still be
 * found, or tells the user when none can, rather than reading an empty list.
 */
function useReadPicked(
  options: Readonly<{
    state: NewDictionaryState;
    sources: NewDictionarySources;
    read: (datasets: readonly ReadableDataset[]) => void;
  }>,
): () => void {
  const { state, sources, read } = options;
  const { t } = useLingui();
  return () => {
    const readable = _getReadableDatasets({
      sources,
      datasetIds: state.pickedDatasetIds,
    });
    if (readable.length === 0) {
      notifyError(
        t`The picked datasets are no longer available. Pick the datasets to learn from.`,
      );
      return;
    }
    read(readable);
  };
}

/**
 * Connects the create flow's state to everything outside it: reading the
 * picked datasets, meaning matches, label and description suggestions, and
 * saving.
 * `NewDictionaryFromDatasetsView` calls it once and hands the result to its
 * steps.
 */
export function useNewDictionaryFlow(
  options: Readonly<FlowOptions>,
): NewDictionaryFlow {
  const { state, dispatch, sources } = options;
  const suggestions = useDictionarySuggestions({
    consent: state.suggestionConsent,
    onConsentDecided: (isApproved) => {
      dispatch({ type: "suggestion_consent_decided", isApproved });
    },
  });
  const reading = useReadWithMatches({ state, dispatch, sources, suggestions });
  useReadOriginDataset({ state, dispatch, sources, read: reading.read });
  const labels = useSuggestLabels({
    proposal: state.proposal,
    readId: state.readId,
    model: suggestions.model,
    requestReply: suggestions.requestReply,
    dispatch,
  });
  const descriptions = useSuggestDescriptions({
    proposal: state.proposal,
    readId: state.readId,
    requestReply: suggestions.requestReply,
    dispatch,
  });
  const readPicked = useReadPicked({ state, sources, read: reading.read });
  const creation = useCreateDictionaryAction({ state, sources });

  return {
    suggestionAvailability: suggestions.availability,
    readPickedDatasets: readPicked,
    isReading: reading.isReading,
    meaningMatchStatus: reading.meaningMatchStatus,
    suggestLabels: labels.suggestLabels,
    getLabelsBlockReason: labels.getLabelsBlockReason,
    suggestingCodeListKey: labels.suggestingCodeListKey,
    descriptions,
    ...creation,
  };
}
