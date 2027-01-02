import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { useGadgetResult } from "@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult";
import { makeGadgetFrameStateFromLoad } from "./makeGadgetFrameStateFromLoad/makeGadgetFrameStateFromLoad";
import { useShownLoad } from "./useShownLoad";
import type { GadgetFrameProps } from "./GadgetFrame.types";

type DataFrameState = {
  shown: ReturnType<typeof useShownLoad>["shown"];
  state: ReturnType<typeof makeGadgetFrameStateFromLoad>;
  retry: () => void;
};

function _makeFrameRetry({
  retry,
  retryScope,
  hasScopeFailed,
}: Readonly<{
  retry: () => void;
  retryScope?: () => void;
  hasScopeFailed: boolean;
}>): () => void {
  return () => {
    retryScope?.();
    // Without its filters known there is nothing to load yet.
    if (!hasScopeFailed) {
      retry();
    }
  };
}

/**
 * A data block's result as its frame draws it: what is on screen, the state it
 * is in, and loading it again.
 */
export function useDataFrameState({
  block,
  data,
  mode,
  scope,
  choices,
  isScopeLoading = false,
  hasScopeFailed = false,
  retryScope,
}: Readonly<GadgetFrameProps>): DataFrameState {
  const opened = GadgetDescriptors.openBlock(block);
  const { load, isLoading, isPlaceholderData, retry } = useGadgetResult({
    block,
    data,
    filters: scope.applied,
    isReady: (opened?.isReady ?? false) && !isScopeLoading && !hasScopeFailed,
    checkMapAccessInViewer: block.kind === "map" && mode !== "edit",
  });
  const { shown, shownLoad } = useShownLoad({
    block,
    scope,
    choices,
    isScopeLoading,
    load,
    isPlaceholderData,
    isRemoved: !opened?.isReady || hasScopeFailed,
  });
  const state = makeGadgetFrameStateFromLoad({
    opened,
    load:
      hasScopeFailed && opened?.isReady
        ? { status: "unavailable", reason: "failed" }
        : shownLoad,
    isLoading: isLoading || isScopeLoading,
    isPlaceholderData,
  });
  return {
    shown,
    state,
    retry: _makeFrameRetry({ retry, retryScope, hasScopeFailed }),
  };
}
