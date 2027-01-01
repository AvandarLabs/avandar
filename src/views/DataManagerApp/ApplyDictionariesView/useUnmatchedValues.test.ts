// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { act, cleanup, renderHook, waitFor } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import {
  COUNTY,
  GENDER,
  SEX_LIST,
  SEX_PICK,
} from "@/views/DataManagerApp/ApplyDictionariesView/__tests__/applyFlow.fixtures";
import { useUnmatchedValues } from "@/views/DataManagerApp/ApplyDictionariesView/useUnmatchedValues";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

const mocks = vi.hoisted(() => {
  return { runQueryMock: vi.fn(), toSqlMock: vi.fn() };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: mocks.runQueryMock } };
});
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: WORKSPACE_ID };
    },
  };
});
vi.mock(
  "$/models/dataDictionaries/ColumnConversion/ColumnConversion",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("$/models/dataDictionaries/ColumnConversion/ColumnConversion")
      >();
    return {
      ...original,
      ColumnConversion: {
        ...original.ColumnConversion,
        toUnmatchedValuesSql: mocks.toSqlMock,
      },
    };
  },
);

const WORKSPACE_ID = "workspace-1" as Workspace.Id;
const USER_A = "00000000-0000-4000-8000-000000000001" as User.Id;
const USER_B = "00000000-0000-4000-8000-000000000002" as User.Id;
const DATASET = { id: "dataset-1", name: "Bronx" } as Dataset.T;
const CODE_LISTS = new Map([[SEX_LIST.id, SEX_LIST]]);

function _triggerAccessChange(
  kind: "sign-out" | "membership-revocation" | "owner-switch",
): void {
  if (kind === "sign-out") {
    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    return;
  }
  if (kind === "membership-revocation") {
    LocationReadScope.revokeWorkspace(WORKSPACE_ID);
    return;
  }
  LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
}

describe("useUnmatchedValues", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    LocationReadScope.resetForTest();
    mocks.toSqlMock.mockReturnValue("SELECT unmatched");
    mocks.runQueryMock.mockResolvedValue({
      data: [
        { value: "7", rows: 3n },
        { value: " X ", rows: 1n },
      ],
    });
  });

  afterEach(() => {
    cleanup();
    LocationReadScope.resetForTest();
  });

  it("reads each coded column's values no pair matches from the raw view", async () => {
    const { result } = renderHook(() => {
      return useUnmatchedValues({
        dataset: DATASET,
        columns: [GENDER, COUNTY],
        picks: { [GENDER.id]: SEX_PICK },
        codeLists: CODE_LISTS,
      });
    });

    await waitFor(() => {
      expect(result.current.status).toBe("ready");
    });
    expect(mocks.toSqlMock).toHaveBeenCalledTimes(1);
    expect(mocks.toSqlMock).toHaveBeenCalledWith(
      expect.objectContaining({
        relationSql: '"ava_raw_dataset-1"',
        valueSql: '"GENDER"',
        limit: 100,
        conversion: expect.objectContaining({
          pairs: SEX_LIST.pairs,
          overrides: [],
        }),
      }),
    );
    expect(mocks.runQueryMock).toHaveBeenCalledWith({
      workspaceId: "workspace-1",
      neededColumnsByDatasetId: { "dataset-1": ["GENDER"] },
      rawSql: "SELECT unmatched",
      signal: expect.any(AbortSignal),
    });
    expect(result.current).toEqual({
      status: "ready",
      result: new Map([
        [
          GENDER.id,
          [
            { value: "7", valueKey: "7", rowCount: 3 },
            { value: " X ", valueKey: "x", rowCount: 1 },
          ],
        ],
      ]),
    });
  });

  it("runs nothing when no picked column has a code list", async () => {
    const { result } = renderHook(() => {
      return useUnmatchedValues({
        dataset: DATASET,
        columns: [GENDER],
        picks: { [GENDER.id]: { ...SEX_PICK, codeListId: undefined } },
        codeLists: CODE_LISTS,
      });
    });

    await waitFor(() => {
      expect(result.current).toEqual({ status: "ready", result: new Map() });
    });
    expect(mocks.runQueryMock).not.toHaveBeenCalled();
  });

  it.each(["sign-out", "membership-revocation", "owner-switch"] as const)(
    "drops an open unmatched read, aborts its signal, and suppresses logs on %s",
    async (transition) => {
      const logErrorSpy = vi
        .spyOn(Logger, "error")
        .mockImplementation(() => {});
      try {
        LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
        let rejectFirst: (reason?: unknown) => void = () => {};
        mocks.runQueryMock.mockReturnValueOnce(
          new Promise((_resolve, reject) => {
            rejectFirst = reject;
          }),
        );
        const { result } = renderHook(() => {
          return useUnmatchedValues({
            dataset: DATASET,
            columns: [GENDER, COUNTY],
            picks: { [GENDER.id]: SEX_PICK },
            codeLists: CODE_LISTS,
          });
        });
        await waitFor(() => {
          expect(mocks.runQueryMock).toHaveBeenCalledTimes(1);
        });
        const capturedSignal = mocks.runQueryMock.mock.calls[0]?.[0]
          ?.signal as AbortSignal;
        expect(capturedSignal).toBeInstanceOf(AbortSignal);
        expect(capturedSignal.aborted).toBe(false);

        act(() => {
          _triggerAccessChange(transition);
        });
        expect(capturedSignal.aborted).toBe(true);
        await act(async () => {
          rejectFirst(new Error("aborted after access loss"));
        });

        expect(result.current).toEqual({ status: "reading" });
        expect(mocks.runQueryMock).toHaveBeenCalledTimes(1);
        expect(logErrorSpy).not.toHaveBeenCalled();
      } finally {
        logErrorSpy.mockRestore();
      }
    },
  );

  it.each(["sign-out", "membership-revocation", "owner-switch"] as const)(
    "discards a delayed unmatched read resolution after %s",
    async (transition) => {
      LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
      let finishFirst: (value: {
        data: ReadonlyArray<{ value: string; rows: bigint }>;
      }) => void = () => {};
      mocks.runQueryMock.mockReturnValueOnce(
        new Promise((resolve) => {
          finishFirst = resolve;
        }),
      );
      const { result } = renderHook(() => {
        return useUnmatchedValues({
          dataset: DATASET,
          columns: [GENDER, COUNTY],
          picks: { [GENDER.id]: SEX_PICK },
          codeLists: CODE_LISTS,
        });
      });
      await waitFor(() => {
        expect(mocks.runQueryMock).toHaveBeenCalledTimes(1);
      });

      act(() => {
        _triggerAccessChange(transition);
      });
      await act(async () => {
        finishFirst({ data: [{ value: "7", rows: 3n }] });
      });

      expect(result.current).toEqual({ status: "reading" });
      expect(mocks.runQueryMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["membership-revocation", "owner-switch"] as const)(
    "does not restart unmatched reads when picks mutate after %s with stale columns",
    async (transition) => {
      LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
      const { result, rerender } = renderHook(
        ({ picks }) => {
          return useUnmatchedValues({
            dataset: DATASET,
            columns: [GENDER, COUNTY],
            picks,
            codeLists: CODE_LISTS,
          });
        },
        { initialProps: { picks: { [GENDER.id]: SEX_PICK } } },
      );
      await waitFor(() => {
        expect(result.current.status).toBe("ready");
      });

      act(() => {
        _triggerAccessChange(transition);
      });
      rerender({
        picks: {
          [GENDER.id]: { ...SEX_PICK, direction: "encode" as const },
        },
      });

      expect(result.current).toEqual({ status: "reading" });
      expect(mocks.runQueryMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["sign-out", "membership-revocation", "owner-switch"] as const)(
    "drops prior ready unmatched values and starts no new query on %s",
    async (transition) => {
      LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
      const { result } = renderHook(() => {
        return useUnmatchedValues({
          dataset: DATASET,
          columns: [GENDER, COUNTY],
          picks: { [GENDER.id]: SEX_PICK },
          codeLists: CODE_LISTS,
        });
      });
      await waitFor(() => {
        expect(result.current.status).toBe("ready");
      });

      act(() => {
        _triggerAccessChange(transition);
      });

      expect(result.current).toEqual({ status: "reading" });
      expect(mocks.runQueryMock).toHaveBeenCalledTimes(1);
    },
  );
});
