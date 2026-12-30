/**
 * Unit tests for `useApplyDictionariesData` covering delayed, confirmed,
 * absent, and failed location settings plus target invalidation on access
 * changes.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { act, cleanup, renderHook, waitFor } from "@/test-utils";
import {
  APPLY_COLUMN_IDS,
  APPLY_DATASET_ID,
  APPLY_LOCATED_COLUMNS,
  APPLY_WORKSPACE_ID,
  makeApplyDataset,
  makeApplyLocationBinding,
  setupApplyCatalogHarness,
  triggerApplyAccessLoss,
} from "@/views/DataManagerApp/ApplyDictionariesView/__tests__/applyLocation.fixtures";
import { useApplyDictionariesData } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyDictionariesData";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => {
  return {
    dataset: undefined as Dataset.T | undefined,
    columns: undefined as DatasetColumn.T[] | undefined,
    bindings: [] as DictionaryBinding.T[],
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: APPLY_WORKSPACE_ID, slug: "demo" };
    },
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useGetById: () => {
        return [mocks.dataset, false, { isLoadingError: false }] as const;
      },
    },
  };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      useGetAll: () => {
        return [mocks.columns, false, { isLoadingError: false }] as const;
      },
    },
  };
});
vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", () => {
  return {
    DictionaryBindingClient: {
      useGetAll: () => {
        return [mocks.bindings, false, { isLoadingError: false }] as const;
      },
    },
  };
});
vi.mock(
  "@/views/DataManagerApp/ApplyDictionariesView/useWorkspaceDictionaryContents",
  () => {
    return {
      useWorkspaceDictionaryContents: () => {
        return {
          dictionaries: [],
          entries: [],
          codeLists: [],
          codings: [],
          isLoading: false,
          hasLoadFailed: false,
        };
      },
    };
  },
);

let queryClient: QueryClient;
let getBindingMock: ReturnType<typeof vi.fn>;
let wrapper: (props: Readonly<{ children: ReactNode }>) => ReactNode;

beforeEach(() => {
  mocks.dataset = makeApplyDataset();
  mocks.columns = [...APPLY_LOCATED_COLUMNS];
  mocks.bindings = [];
  const harness = setupApplyCatalogHarness(() => {
    return mocks.dataset;
  });
  queryClient = harness.queryClient;
  getBindingMock = harness.getBindingMock;
  wrapper = harness.wrapper;
});

afterEach(async () => {
  cleanup();
  await LocationReadScope.flushPendingCleanups();
  CatalogReads.resetForTest();
  LocationReadScope.resetForTest();
  queryClient.clear();
});

describe("useApplyDictionariesData", () => {
  it("waits on a delayed location binding and returns stored targets in columnIdx order", async () => {
    let resolveBinding!: (
      binding: DatasetGeocodingBinding.T | undefined,
    ) => void;
    getBindingMock.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveBinding = resolve;
      }),
    );
    const { result } = renderHook(
      () => {
        return useApplyDictionariesData(APPLY_DATASET_ID);
      },
      { wrapper },
    );

    expect(result.current.columns).toBeUndefined();
    expect(result.current.isLoading).toBe(true);
    expect(result.current.hasLoadFailed).toBe(false);

    await act(async () => {
      resolveBinding(makeApplyLocationBinding());
    });
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(
      result.current.columns?.map((column) => {
        return column.id;
      }),
    ).toEqual([APPLY_COLUMN_IDS.street, APPLY_COLUMN_IDS.realLat]);
  });

  it("returns all non-kept-copy columns when location settings are confirmed absent", async () => {
    getBindingMock.mockResolvedValueOnce(undefined);
    const { result } = renderHook(
      () => {
        return useApplyDictionariesData(APPLY_DATASET_ID);
      },
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(
      result.current.columns?.map((column) => {
        return column.id;
      }),
    ).toEqual([
      APPLY_COLUMN_IDS.boundLng,
      APPLY_COLUMN_IDS.street,
      APPLY_COLUMN_IDS.boundLat,
      APPLY_COLUMN_IDS.realLat,
      APPLY_COLUMN_IDS.boundMatch,
    ]);
  });

  it("reports a load failure and withholds columns when location settings fail", async () => {
    getBindingMock.mockRejectedValueOnce(new Error("settings failed"));
    const { result } = renderHook(
      () => {
        return useApplyDictionariesData(APPLY_DATASET_ID);
      },
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.hasLoadFailed).toBe(true);
    });
    expect(result.current.columns).toBeUndefined();
    expect(result.current.isLoading).toBe(true);
  });

  it.each(["sign-out", "membership-revocation", "owner-switch"] as const)(
    "drops targets and ignores a delayed location binding on %s",
    async (transition) => {
      let resolveBinding!: (
        binding: DatasetGeocodingBinding.T | undefined,
      ) => void;
      getBindingMock.mockReturnValueOnce(
        new Promise((resolve) => {
          resolveBinding = resolve;
        }),
      );
      const { result } = renderHook(
        () => {
          return useApplyDictionariesData(APPLY_DATASET_ID);
        },
        { wrapper },
      );

      await waitFor(() => {
        expect(getBindingMock).toHaveBeenCalledTimes(1);
      });
      act(() => {
        triggerApplyAccessLoss(transition);
      });
      await act(async () => {
        resolveBinding(makeApplyLocationBinding());
      });

      expect(result.current.columns).toBeUndefined();
      expect(result.current.isLoading).toBe(true);
    },
  );
});
