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
import { buildMatchConversion } from "@/views/DataManagerApp/ApplyDictionariesView/applyInputs/applyInputs";
import {
  buildPreviewSql,
  usePreviewRows,
} from "@/views/DataManagerApp/ApplyDictionariesView/usePreviewRows";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

const mocks = vi.hoisted(() => {
  return { runQueryMock: vi.fn() };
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

const WORKSPACE_ID = "11111111-1111-4111-8111-111111111111" as Workspace.Id;
const USER_A = "00000000-0000-4000-8000-000000000001" as User.Id;
const USER_B = "00000000-0000-4000-8000-000000000002" as User.Id;
const DATASET = { id: "dataset-1", name: "Bronx" } as Dataset.T;
const CONVERSION = {
  ...buildMatchConversion({
    column: GENDER,
    pick: SEX_PICK,
    codeList: SEX_LIST,
  }),
  isOrdered: true,
};
const COLUMNS = [
  { column: GENDER, conversion: CONVERSION },
  { column: COUNTY, conversion: undefined },
];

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

describe("usePreviewRows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    LocationReadScope.resetForTest();
  });

  afterEach(() => {
    cleanup();
    LocationReadScope.resetForTest();
  });

  it("reads 50 stored rows with each converted column's result beside it", () => {
    const sql = buildPreviewSql({ datasetId: DATASET.id, columns: COLUMNS });

    expect(sql).toMatch(/^SELECT CAST\("GENDER" AS VARCHAR\) AS "r0", /);
    expect(sql).toContain('AS "c0"');
    expect(sql).toContain('CAST("county" AS VARCHAR) AS "r1"');
    expect(sql).not.toContain('"c1"');
    // An ordered list previews as text: its ENUM needs the data's kept values.
    expect(sql).not.toContain("ENUM");
    expect(sql).toMatch(/FROM "ava_raw_dataset-1" LIMIT 50$/);
  });

  it("reads nothing until the drawer is open, then lines cells up with columns", async () => {
    mocks.runQueryMock.mockResolvedValue({
      data: [
        { r0: "1", c0: "Male", r1: "Bronx" },
        { r0: null, c0: null, r1: "Kings" },
      ],
    });
    const { result, rerender } = renderHook(
      ({ isEnabled }) => {
        return usePreviewRows({
          dataset: DATASET,
          columns: COLUMNS,
          isEnabled,
        });
      },
      { initialProps: { isEnabled: false } },
    );
    expect(mocks.runQueryMock).not.toHaveBeenCalled();

    rerender({ isEnabled: true });

    await waitFor(() => {
      expect(result.current).toEqual({
        status: "ready",
        result: [
          [
            { raw: "1", converted: "Male" },
            { raw: "Bronx", converted: undefined },
          ],
          [
            { raw: "", converted: "" },
            { raw: "Kings", converted: undefined },
          ],
        ],
      });
    });
  });

  it("drops preview results and runs no query when target columns clear", async () => {
    let finishFirst: (value: {
      data: ReadonlyArray<Record<string, unknown>>;
    }) => void = () => {};
    mocks.runQueryMock.mockReturnValueOnce(
      new Promise((resolve) => {
        finishFirst = resolve;
      }),
    );
    const { result, rerender } = renderHook(
      ({ columns }) => {
        return usePreviewRows({ dataset: DATASET, columns, isEnabled: true });
      },
      { initialProps: { columns: COLUMNS } },
    );
    expect(mocks.runQueryMock).toHaveBeenCalledTimes(1);

    rerender({ columns: [] });
    finishFirst({ data: [{ r0: "1", c0: "Male", r1: "Bronx" }] });
    await Promise.resolve();

    expect(result.current).toEqual({ status: "reading" });
    expect(mocks.runQueryMock).toHaveBeenCalledTimes(1);
  });

  it.each(["sign-out", "membership-revocation", "owner-switch"] as const)(
    "drops an open preview read, aborts its signal, and suppresses post-revocation logs on %s",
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
          return usePreviewRows({
            dataset: DATASET,
            columns: COLUMNS,
            isEnabled: true,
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

  it.each(["membership-revocation", "owner-switch"] as const)(
    "does not restart preview when conversion or isEnabled changes after %s",
    async (transition) => {
      LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
      mocks.runQueryMock.mockResolvedValueOnce({
        data: [{ r0: "1", c0: "Male", r1: "Bronx" }],
      });
      const { result, rerender } = renderHook(
        ({ columns, isEnabled }) => {
          return usePreviewRows({ dataset: DATASET, columns, isEnabled });
        },
        { initialProps: { columns: COLUMNS, isEnabled: true } },
      );
      await waitFor(() => {
        expect(result.current.status).toBe("ready");
      });

      act(() => {
        _triggerAccessChange(transition);
      });
      rerender({
        columns: [
          { column: GENDER, conversion: undefined },
          { column: COUNTY, conversion: undefined },
        ],
        isEnabled: true,
      });
      rerender({ columns: COLUMNS, isEnabled: false });
      rerender({ columns: COLUMNS, isEnabled: true });

      expect(result.current).toEqual({ status: "reading" });
      expect(mocks.runQueryMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["sign-out", "membership-revocation", "owner-switch"] as const)(
    "drops prior ready preview rows and starts no new query on %s with non-empty columns",
    async (transition) => {
      LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
      mocks.runQueryMock.mockResolvedValueOnce({
        data: [{ r0: "1", c0: "Male", r1: "Bronx" }],
      });
      const { result } = renderHook(() => {
        return usePreviewRows({
          dataset: DATASET,
          columns: COLUMNS,
          isEnabled: true,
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
