/**
 * Integration tests verifying `useApplyDictionariesData`, `useDatasetProfiles`
 * (`readsRawValues: true`), `usePreviewRows`, and `useUnmatchedValues` keep
 * bound location outputs and kept copies out of `ava_raw_` and drop reads on
 * access loss without starting new queries.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { act, cleanup, renderHook, waitFor } from "@/test-utils";
import {
  NYS,
  SEX_ENTRY,
  SEX_LIST,
} from "@/views/DataManagerApp/ApplyDictionariesView/__tests__/applyFlow.fixtures";
import {
  APPLY_COLUMN_IDS,
  APPLY_DATASET_ID,
  APPLY_LOCATED_COLUMNS,
  APPLY_USER_A,
  APPLY_WORKSPACE_ID,
  makeApplyDataset,
  setupApplyCatalogHarness,
  triggerApplyAccessLoss,
} from "@/views/DataManagerApp/ApplyDictionariesView/__tests__/applyLocation.fixtures";
import { useApplyDictionariesData } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyDictionariesData";
import { useDatasetProfiles } from "@/views/DataManagerApp/ApplyDictionariesView/useDatasetProfiles";
import { usePreviewRows } from "@/views/DataManagerApp/ApplyDictionariesView/usePreviewRows";
import { useUnmatchedValues } from "@/views/DataManagerApp/ApplyDictionariesView/useUnmatchedValues";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ColumnPick } from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => {
  return {
    runQuery: vi.fn(),
    dataset: undefined as Dataset.T | undefined,
    columns: undefined as DatasetColumn.T[] | undefined,
    bindings: [] as DictionaryBinding.T[],
  };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: mocks.runQuery } };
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

type RawQueryArg = Readonly<{
  rawSql: string;
  neededColumnsByDatasetId: Record<string, string[]>;
}>;

function _deferred<Value>() {
  let resolve!: (value: Value) => void;
  const promise = new Promise<Value>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function _mockRawReadResults(): void {
  mocks.runQuery.mockImplementation(async (params: { rawSql: string }) => {
    if (params.rawSql.includes("non_null_0")) {
      return {
        data: [
          {
            row_count: 2n,
            non_null_0: 2n,
            distinct_0: 2n,
            non_null_1: 2n,
            distinct_1: 1n,
          },
        ],
      };
    }
    if (params.rawSql.includes("column_index")) {
      return { data: [{ column_index: 0, value: "Main St", row_count: 2n }] };
    }
    if (params.rawSql.includes('AS "r0"')) {
      return { data: [{ r0: "Main St", r1: "40.7" }] };
    }
    return { data: [{ value: "Main St", rows: 2n }] };
  });
}

function useApplyRawReads() {
  const data = useApplyDictionariesData(APPLY_DATASET_ID);
  const profiles = useDatasetProfiles({
    dataset: data.dataset,
    columns: data.columns,
    bindings: data.existingBindings,
  });
  const preview = usePreviewRows({
    dataset: data.dataset ?? makeApplyDataset(),
    columns: (data.columns ?? []).map((column) => {
      return { column, conversion: undefined };
    }),
    isEnabled: true,
  });
  return { data, profiles, preview };
}

let queryClient: QueryClient;
let getBindingMock: ReturnType<typeof vi.fn>;
let wrapper: (props: Readonly<{ children: ReactNode }>) => ReactNode;

beforeEach(() => {
  mocks.runQuery.mockReset();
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

describe("ApplyDictionaries raw reads gating", () => {
  it("keeps bound outputs and kept copies out of raw profiles, preview, and unmatched SQL", async () => {
    _mockRawReadResults();
    const pick: ColumnPick = {
      dictionaryId: NYS,
      entryId: SEX_ENTRY.id,
      codeListId: SEX_LIST.id,
      direction: "decode",
      mode: "convert",
      isDirectionFromData: false,
      keepsOriginal: false,
    };
    const picks: Record<string, ColumnPick> = {
      [APPLY_COLUMN_IDS.street]: pick,
      [APPLY_COLUMN_IDS.boundLat]: pick,
      [APPLY_COLUMN_IDS.keptCopy]: pick,
    };
    const codeLists = new Map([[SEX_LIST.id, SEX_LIST]]);

    const { result } = renderHook(
      () => {
        const data = useApplyDictionariesData(APPLY_DATASET_ID);
        const profiles = useDatasetProfiles({
          dataset: data.dataset,
          columns: data.columns,
          bindings: data.existingBindings,
        });
        const preview = usePreviewRows({
          dataset: data.dataset ?? makeApplyDataset(),
          columns: (data.columns ?? []).map((column) => {
            return { column, conversion: undefined };
          }),
          isEnabled: data.columns !== undefined,
        });
        const unmatched = useUnmatchedValues({
          dataset: data.columns ? data.dataset : undefined,
          columns: data.columns,
          picks,
          codeLists,
        });
        return { data, profiles, preview, unmatched };
      },
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.profiles.status).toBe("ready");
      expect(result.current.preview.status).toBe("ready");
      expect(result.current.unmatched.status).toBe("ready");
    });

    const calls = mocks.runQuery.mock.calls.map(([arg]) => {
      return arg as RawQueryArg;
    });
    expect(calls).toHaveLength(4);
    calls.forEach((call) => {
      expect(call.rawSql).toContain(`"ava_raw_${APPLY_DATASET_ID}"`);
      expect(call.rawSql).not.toContain("location_latitude_2");
      expect(call.rawSql).not.toContain("renamed_lng");
      expect(call.rawSql).not.toContain("location_match");
      expect(call.rawSql).not.toContain("street_original");
      const needed = call.neededColumnsByDatasetId[APPLY_DATASET_ID] ?? [];
      expect(needed).not.toContain("location_latitude_2");
      expect(needed).not.toContain("renamed_lng");
      expect(needed).not.toContain("location_match");
      expect(needed).not.toContain("street_original");
    });
    const summaryCall = calls.find((call) => {
      return call.rawSql.includes("non_null_0");
    });
    const valuesCall = calls.find((call) => {
      return call.rawSql.includes("column_index");
    });
    const previewCall = calls.find((call) => {
      return call.rawSql.includes('AS "r0"');
    });
    const unmatchedCall = calls.find((call) => {
      return (
        call !== summaryCall && call !== valuesCall && call !== previewCall
      );
    });
    expect(summaryCall?.neededColumnsByDatasetId[APPLY_DATASET_ID]).toEqual([
      "street",
      "latitude",
    ]);
    expect(valuesCall?.neededColumnsByDatasetId[APPLY_DATASET_ID]).toEqual([
      "street",
      "latitude",
    ]);
    expect(previewCall?.neededColumnsByDatasetId[APPLY_DATASET_ID]).toEqual([
      "street",
      "latitude",
    ]);
    expect(unmatchedCall?.neededColumnsByDatasetId[APPLY_DATASET_ID]).toEqual([
      "street",
    ]);
  });

  it.each(["sign-out", "membership-revocation", "owner-switch"] as const)(
    "drops targets, preview, and delayed profile reads on %s without starting new reads",
    async (transition) => {
      const pendingProfile = _deferred<{
        data: ReadonlyArray<Record<string, unknown>>;
      }>();
      const pendingPreview = _deferred<{
        data: ReadonlyArray<Record<string, unknown>>;
      }>();
      mocks.runQuery.mockImplementation((params: { rawSql: string }) => {
        return params.rawSql.includes('AS "r0"')
          ? pendingPreview.promise
          : pendingProfile.promise;
      });

      const { result } = renderHook(useApplyRawReads, { wrapper });

      await waitFor(() => {
        expect(result.current.data.columns).toHaveLength(2);
        expect(mocks.runQuery).toHaveBeenCalledTimes(2);
      });

      act(() => {
        triggerApplyAccessLoss(transition);
      });
      await act(async () => {
        pendingProfile.resolve({
          data: [{ row_count: 1n, non_null_0: 1n, distinct_0: 1n }],
        });
        pendingPreview.resolve({ data: [{ r0: "Main St", r1: "40.7" }] });
      });

      expect(result.current.data.columns).toBeUndefined();
      expect(result.current.profiles).toEqual({ status: "reading" });
      expect(result.current.preview).toEqual({ status: "reading" });
      expect(mocks.runQuery).toHaveBeenCalledTimes(2);
    },
  );

  it.each(["sign-out", "membership-revocation", "owner-switch"] as const)(
    "drops prior ready targets, profiles, and preview on %s without starting new reads",
    async (transition) => {
      _mockRawReadResults();
      const { result } = renderHook(useApplyRawReads, { wrapper });

      await waitFor(() => {
        expect(result.current.profiles.status).toBe("ready");
        expect(result.current.preview.status).toBe("ready");
      });
      const callCountBeforeLoss = mocks.runQuery.mock.calls.length;

      act(() => {
        triggerApplyAccessLoss(transition);
      });

      expect(result.current.data.columns).toBeUndefined();
      expect(result.current.profiles).toEqual({ status: "reading" });
      expect(result.current.preview).toEqual({ status: "reading" });
      expect(mocks.runQuery).toHaveBeenCalledTimes(callCountBeforeLoss);
    },
  );

  it.each(["SIGNED_IN", "mirror-refresh", "onReconnect"] as const)(
    "recovers targets, profiles, and preview cleanly after same-user %s",
    async (trigger) => {
      _mockRawReadResults();
      const { result } = renderHook(useApplyRawReads, { wrapper });
      await waitFor(() => {
        expect(result.current.profiles.status).toBe("ready");
        expect(result.current.preview.status).toBe("ready");
      });
      const callsBefore = mocks.runQuery.mock.calls.length;
      act(() => {
        if (trigger === "onReconnect") {
          LocationReadScope.onReconnect();
        } else if (trigger === "mirror-refresh") {
          LocationReadScope.onAuthChange("TOKEN_REFRESHED", APPLY_USER_A, {
            mirrorRefreshed: true,
          });
        } else {
          LocationReadScope.onAuthChange("SIGNED_IN", APPLY_USER_A);
        }
      });
      await waitFor(() => {
        expect(getBindingMock).toHaveBeenCalledTimes(2);
        expect(result.current.data.isLoading).toBe(false);
        expect(result.current.profiles.status).toBe("ready");
        expect(result.current.preview.status).toBe("ready");
      });
      if (trigger === "SIGNED_IN") {
        expect(mocks.runQuery.mock.calls.length).toBeGreaterThan(callsBefore);
      }
    },
  );

  it("preserves raw reads without extra fetches on bare web TOKEN_REFRESHED", async () => {
    _mockRawReadResults();
    const { result } = renderHook(useApplyRawReads, { wrapper });
    await waitFor(() => {
      expect(result.current.profiles.status).toBe("ready");
      expect(result.current.preview.status).toBe("ready");
    });
    const callsBefore = mocks.runQuery.mock.calls.length;
    act(() => {
      LocationReadScope.onAuthChange("TOKEN_REFRESHED", APPLY_USER_A);
    });
    expect(getBindingMock).toHaveBeenCalledTimes(1);
    expect(mocks.runQuery.mock.calls.length).toBe(callsBefore);
  });
});
