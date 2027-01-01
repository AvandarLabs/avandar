import { describe, expect, it } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { act, renderHook } from "@/test-utils";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { OpenDatasetInfo } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";

function _makeOpenDataset(key: string): OpenDatasetInfo {
  const virtualDatasetId = `virtual-${key}` as VirtualDataset.Id;
  return {
    datasetId: `dataset-${key}` as Dataset.Id,
    name: key,
    virtualDatasetId,
    seenVirtualDataset: createPartialDoubleForTest<VirtualDataset.T>({
      id: virtualDatasetId,
      rawSql: "SELECT 1",
    }),
  };
}

describe("Data Explorer seen query", () => {
  it("keeps the query of a dataset that was opened while another was saving", () => {
    const { result } = renderHook(
      () => {
        return DataExplorerStateManager.useContext();
      },
      { wrapper: DataExplorerStateManager.Provider },
    );
    const saved = _makeOpenDataset("saved").seenVirtualDataset!;
    const openedSince = _makeOpenDataset("opened-since");

    act(() => {
      result.current[1].setOpenDataset(openedSince);
    });
    act(() => {
      result.current[1].setSeenVirtualDataset(saved);
    });

    expect(result.current[0].openDataset).toEqual(openedSince);
  });
});
