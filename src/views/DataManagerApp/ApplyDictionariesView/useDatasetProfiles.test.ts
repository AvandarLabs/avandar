// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { act, cleanup, renderHook, waitFor } from "@/test-utils";
import { useDatasetProfiles } from "@/views/DataManagerApp/ApplyDictionariesView/useDatasetProfiles";
import type { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

const { profileMock } = vi.hoisted(() => {
  return { profileMock: vi.fn() };
});

vi.mock(
  "@/lib/dataDictionaries/profileDatasetColumns/profileDatasetColumns",
  () => {
    return { profileDatasetColumns: profileMock };
  },
);
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: WORKSPACE_ID, slug: "demo" };
    },
  };
});

const WORKSPACE_ID = "11111111-1111-4111-8111-111111111111" as Workspace.Id;
const USER_A = "00000000-0000-4000-8000-000000000001" as User.Id;
const USER_B = "00000000-0000-4000-8000-000000000002" as User.Id;
const DATASET = { id: "dataset-1", name: "Kings" } as Dataset.T;

function _column(name: string): DatasetColumn.T {
  return {
    id: `col-${name}`,
    name,
    dataType: "varchar",
    columnIdx: 0,
  } as DatasetColumn.T;
}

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

describe("useDatasetProfiles", () => {
  beforeEach(() => {
    profileMock.mockReset();
    LocationReadScope.resetForTest();
  });

  afterEach(() => {
    cleanup();
    LocationReadScope.resetForTest();
  });
  it("drops a read that finishes after the columns changed", async () => {
    let finishFirst: (profiles: ColumnProfile.T[]) => void = () => {
      return undefined;
    };
    profileMock
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishFirst = resolve;
        }),
      )
      .mockResolvedValueOnce([{ columnName: "renamed" }]);
    const { result, rerender } = renderHook(
      (props: { columns: DatasetColumn.T[] }) => {
        return useDatasetProfiles({
          dataset: DATASET,
          columns: props.columns,
          bindings: [],
        });
      },
      { initialProps: { columns: [_column("GENDER")] } },
    );

    rerender({ columns: [_column("renamed")] });
    await act(async () => {
      finishFirst([{ columnName: "GENDER" } as ColumnProfile.T]);
    });

    await waitFor(() => {
      expect(result.current).toEqual({
        status: "ready",
        profiles: [{ columnName: "renamed" }],
      });
    });
  });

  it("profiles a converted column as the type it is stored as", async () => {
    profileMock.mockReset().mockResolvedValue([]);
    const gender = { ..._column("GENDER"), columnIdx: 1 };
    const caseId = _column("case_id");
    const bindings = [
      {
        datasetColumnId: gender.id,
        mode: "convert",
        replacedDataType: "bigint",
      },
      {
        datasetColumnId: caseId.id,
        mode: "reference",
        replacedDataType: undefined,
      },
    ] as DictionaryBinding.T[];

    renderHook(() => {
      return useDatasetProfiles({
        dataset: DATASET,
        columns: [gender, caseId],
        bindings,
      });
    });

    await waitFor(() => {
      expect(profileMock).toHaveBeenCalledTimes(1);
    });
    expect(profileMock.mock.calls[0]?.[0].columns).toEqual([
      { name: "case_id", dataType: "varchar" },
      { name: "GENDER", dataType: "bigint" },
    ]);
  });

  it("profiles a converted column with no replaced type as its detected type", async () => {
    profileMock.mockReset().mockResolvedValue([]);
    const gender = { ..._column("GENDER"), detectedDataType: "BIGINT" };
    const bindings = [
      {
        datasetColumnId: gender.id,
        mode: "convert",
        replacedDataType: undefined,
      },
    ] as DictionaryBinding.T[];

    renderHook(() => {
      return useDatasetProfiles({
        dataset: DATASET,
        columns: [gender] as DatasetColumn.T[],
        bindings,
      });
    });

    await waitFor(() => {
      expect(profileMock).toHaveBeenCalledTimes(1);
    });
    expect(profileMock.mock.calls[0]?.[0].columns).toEqual([
      { name: "GENDER", dataType: "bigint" },
    ]);
  });

  it.each(["sign-out", "membership-revocation", "owner-switch"] as const)(
    "drops an open profile read and starts no new call on %s",
    async (transition) => {
      LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
      let finishRead: (profiles: ColumnProfile.T[]) => void = () => {};
      profileMock.mockReturnValueOnce(
        new Promise((resolve) => {
          finishRead = resolve;
        }),
      );
      const { result } = renderHook(() => {
        return useDatasetProfiles({
          dataset: DATASET,
          columns: [_column("street")],
          bindings: [],
        });
      });

      await waitFor(() => {
        expect(profileMock).toHaveBeenCalledTimes(1);
      });

      act(() => {
        _triggerAccessChange(transition);
      });
      await act(async () => {
        finishRead([{ columnName: "street" } as ColumnProfile.T]);
      });

      expect(result.current).toEqual({ status: "reading" });
      expect(profileMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["sign-out", "membership-revocation", "owner-switch"] as const)(
    "drops prior ready profiles and starts no new call on %s",
    async (transition) => {
      LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
      profileMock.mockResolvedValueOnce([
        { columnName: "street" } as ColumnProfile.T,
      ]);
      const { result } = renderHook(() => {
        return useDatasetProfiles({
          dataset: DATASET,
          columns: [_column("street")],
          bindings: [],
        });
      });

      await waitFor(() => {
        expect(result.current).toEqual({
          status: "ready",
          profiles: [{ columnName: "street" }],
        });
      });

      act(() => {
        _triggerAccessChange(transition);
      });

      expect(result.current).toEqual({ status: "reading" });
      expect(profileMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["membership-revocation", "owner-switch"] as const)(
    "does not restart profiling when bindings mutate after %s with stale columns",
    async (transition) => {
      LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
      profileMock.mockResolvedValueOnce([
        { columnName: "street" } as ColumnProfile.T,
      ]);
      const street = _column("street");
      const { result, rerender } = renderHook(
        ({ bindings }) => {
          return useDatasetProfiles({
            dataset: DATASET,
            columns: [street],
            bindings,
          });
        },
        { initialProps: { bindings: [] as DictionaryBinding.T[] } },
      );

      await waitFor(() => {
        expect(result.current.status).toBe("ready");
      });

      act(() => {
        _triggerAccessChange(transition);
      });
      rerender({
        bindings: [
          {
            datasetColumnId: street.id,
            mode: "convert",
            replacedDataType: "bigint",
          } as DictionaryBinding.T,
        ],
      });

      expect(result.current).toEqual({ status: "reading" });
      expect(profileMock).toHaveBeenCalledTimes(1);
    },
  );
});
