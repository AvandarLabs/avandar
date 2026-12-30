/**
 * Integration tests verifying `CodeListPopover` and `useUnlabeledValueCount`
 * gate raw unlabeled-value count queries on verified location settings and
 * non-output `codes.datasetColumnId`.
 */

import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { CodeListPopover } from "@/components/dataDictionaries/CodeListPopover/CodeListPopover";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@/test-utils";
import type { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => {
  return {
    runQuery: vi.fn(),
    bindingsByColumnId: new Map<string, DictionaryBinding.T[]>(),
  };
});

vi.mock("@avandar/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@avandar/ui")>();
  return {
    ...actual,
    Link: ({ children }: { children: ReactNode }) => {
      return createElement("a", { href: "#dictionary" }, children);
    },
  };
});
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: WORKSPACE_ID, slug: "demo" };
    },
  };
});
vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: mocks.runQuery } };
});
vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", () => {
  return {
    DictionaryBindingClient: {
      useGetAll: (options: {
        where?: { dataset_column_id?: { eq?: string } };
      }) => {
        const columnId = options.where?.dataset_column_id?.eq ?? "";
        return [
          mocks.bindingsByColumnId.get(columnId) ?? [],
          false,
          { isLoadingError: false },
        ] as const;
      },
    },
  };
});

const WORKSPACE_ID = "11111111-1111-4111-8111-111111111111" as Workspace.Id;
const USER_A = "00000000-0000-4000-8000-000000000001" as User.Id;
const USER_B = "00000000-0000-4000-8000-000000000002" as User.Id;
const DATASET_ID = "22222222-2222-4222-8222-222222222222" as Dataset.Id;
const LOC_ID =
  "33333333-3333-4333-8333-333333333333" as DatasetGeocodingBinding.Id;
const STREET_ID = "44444444-4444-4444-8444-444444444401" as DatasetColumn.Id;
const REAL_LAT_ID = "44444444-4444-4444-8444-444444444402" as DatasetColumn.Id;
const BOUND_LAT_ID = "44444444-4444-4444-8444-444444444403" as DatasetColumn.Id;
const BOUND_LNG_ID = "44444444-4444-4444-8444-444444444404" as DatasetColumn.Id;
const BOUND_MATCH_ID =
  "44444444-4444-4444-8444-444444444405" as DatasetColumn.Id;
const DICT_ID = "55555555-5555-4555-8555-555555555555" as DataDictionary.Id;
const ENTRY_ID =
  "66666666-6666-4666-8666-666666666666" as DataDictionaryEntry.Id;
const LIST_ID =
  "77777777-7777-4777-8777-777777777777" as DataDictionaryCodeList.Id;

function _makeDataset(): Dataset.T {
  return Model.make("Dataset", {
    id: DATASET_ID,
    name: "Field sites",
    sourceType: "csv_file",
    workspaceId: WORKSPACE_ID,
    ownerId: USER_A,
    ownerProfileId:
      "99999999-9999-4999-8999-999999999999" as Dataset.T["ownerProfileId"],
    isRestricted: false,
    description: undefined,
    dateOfLastSync: undefined,
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  });
}

function _makeLocationSettings(): DatasetGeocodingBinding.T {
  return Model.make("DatasetGeocodingBinding", {
    id: LOC_ID,
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    addressColumnIds: [STREET_ID],
    latitudeColumnId: BOUND_LAT_ID,
    longitudeColumnId: BOUND_LNG_ID,
    matchColumnId: BOUND_MATCH_ID,
    countryCode: "us",
    language: "en",
    consentedAt: "2026-12-20T00:00:00.000Z",
    consentedBy: USER_A,
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  });
}

function _makeConvertBinding(
  columnId: DatasetColumn.Id,
): DictionaryBinding.T {
  return Model.make("DictionaryBinding", {
    id: "88888888-8888-4888-8888-888888888888" as DictionaryBinding.Id,
    workspaceId: WORKSPACE_ID,
    datasetId: DATASET_ID,
    datasetColumnId: columnId,
    dictionaryId: DICT_ID,
    entryId: ENTRY_ID,
    codeListId: LIST_ID,
    mode: "convert",
    direction: "decode",
    keepsOriginal: false,
    appliedDictionaryVersion: 1,
    pinnedIsOrdered: undefined,
    pinnedPairs: undefined,
    replacedDataType: "varchar",
    valueOverrides: [],
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  });
}

function _makeCodes(datasetColumnId: DatasetColumn.Id): ColumnCodes.T {
  return {
    datasetColumnId,
    dictionaryId: DICT_ID,
    dictionaryName: "NYS codes",
    entryName: "location_quality",
    codeListName: "Quality codes",
    isOrdered: false,
    mode: "convert",
    direction: "decode",
    pairs: [
      { code: "1", label: "Exact", acceptedSpellings: [], isMissing: false },
    ],
    isPinned: false,
    appliedDictionaryVersion: 1,
    currentDictionaryVersion: 1,
    isSourceDeleted: false,
    keepsOriginal: false,
  };
}

function _triggerAccessLoss(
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

let queryClient: QueryClient;
let getBindingMock: ReturnType<typeof vi.fn>;

function _renderPopover(
  options: Readonly<{ columnName: string; columnId: DatasetColumn.Id }>,
): void {
  render(
    <CodeListPopover
      columnName={options.columnName}
      datasetId={DATASET_ID}
      codes={_makeCodes(options.columnId)}
    />,
    {
      wrapper: ({ children }) => {
        return createElement(
          QueryClientProvider,
          { client: queryClient },
          children,
        );
      },
    },
  );
  fireEvent.focus(
    screen.getByRole("button", { name: `Code list for ${options.columnName}` }),
  );
}

beforeEach(() => {
  mocks.runQuery.mockReset().mockResolvedValue({
    data: [{ unlabeled_count: 3n }],
  });
  mocks.bindingsByColumnId.clear();
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  getBindingMock = vi.fn(async () => {
    return _makeLocationSettings();
  });
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  LocationReadScope.setDependenciesForTest({
    queryClient,
    duckDbClient: { dropTableViewAndFile: vi.fn(async () => {}) },
    waitForPlatform: async () => {
      return "web";
    },
    isDesktop: () => {
      return false;
    },
  });
  CatalogReads.setDependenciesForTest({
    queryClient,
    waitForPlatform: async () => {
      return "web";
    },
    isOnline: () => {
      return true;
    },
    getDatasetById: async () => {
      return _makeDataset();
    },
    getGeocodingBindingByDatasetId: getBindingMock,
    assertMembershipFn: async () => {
      return USER_A;
    },
    assertRelationsFn: async ({ referencedDatasetIds }) => {
      return [...referencedDatasetIds] as Dataset.Id[];
    },
  });
  LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
});

afterEach(async () => {
  cleanup();
  await LocationReadScope.flushPendingCleanups();
  CatalogReads.resetForTest();
  LocationReadScope.resetForTest();
  queryClient.clear();
});

describe("CodeListPopover unlabeled value count gating", () => {
  it("blocks raw count queries for a stale convert binding to a bound output column ID", async () => {
    mocks.bindingsByColumnId.set(BOUND_LAT_ID, [
      _makeConvertBinding(BOUND_LAT_ID),
    ]);

    _renderPopover({
      columnName: "location_latitude_2",
      columnId: BOUND_LAT_ID,
    });
    const dialog = await screen.findByRole("dialog");

    await waitFor(() => {
      expect(getBindingMock).toHaveBeenCalledTimes(1);
    });
    expect(mocks.runQuery).not.toHaveBeenCalled();
    expect(dialog).not.toHaveTextContent(
      "values in the data have no target value",
    );
  });

  it("retains normal converted counts for a real stored column named latitude", async () => {
    mocks.bindingsByColumnId.set(REAL_LAT_ID, [
      _makeConvertBinding(REAL_LAT_ID),
    ]);

    _renderPopover({ columnName: "latitude", columnId: REAL_LAT_ID });
    const dialog = await screen.findByRole("dialog");

    await waitFor(() => {
      expect(dialog).toHaveTextContent(
        "3 values in the data have no target value.",
      );
    });
    expect(mocks.runQuery).toHaveBeenCalledTimes(1);
    expect(mocks.runQuery.mock.calls[0]?.[0].rawSql).toContain(
      `"ava_raw_${DATASET_ID}"`,
    );
  });

  it("waits until location settings are verified before reading raw counts", async () => {
    let resolveSettings!: (
      binding: DatasetGeocodingBinding.T | undefined,
    ) => void;
    getBindingMock.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSettings = resolve;
      }),
    );
    mocks.bindingsByColumnId.set(STREET_ID, [_makeConvertBinding(STREET_ID)]);

    _renderPopover({ columnName: "street", columnId: STREET_ID });
    const dialog = await screen.findByRole("dialog");
    expect(mocks.runQuery).not.toHaveBeenCalled();

    await act(async () => {
      resolveSettings(undefined);
    });
    await waitFor(() => {
      expect(dialog).toHaveTextContent(
        "3 values in the data have no target value.",
      );
    });
  });

  it.each(["sign-out", "membership-revocation", "owner-switch"] as const)(
    "clears the unlabeled value count on %s without starting a new raw query",
    async (transition) => {
      mocks.bindingsByColumnId.set(STREET_ID, [_makeConvertBinding(STREET_ID)]);
      getBindingMock.mockResolvedValueOnce(undefined);

      _renderPopover({ columnName: "street", columnId: STREET_ID });
      const dialog = await screen.findByRole("dialog");
      await waitFor(() => {
        expect(dialog).toHaveTextContent(
          "3 values in the data have no target value.",
        );
      });

      act(() => {
        _triggerAccessLoss(transition);
      });
      await waitFor(() => {
        expect(dialog).not.toHaveTextContent(
          "values in the data have no target value",
        );
      });
      expect(mocks.runQuery).toHaveBeenCalledTimes(1);
    },
  );

  it("skips raw counts when location settings fail to load", async () => {
    getBindingMock.mockRejectedValueOnce(new Error("settings failed"));
    mocks.bindingsByColumnId.set(STREET_ID, [_makeConvertBinding(STREET_ID)]);

    _renderPopover({ columnName: "street", columnId: STREET_ID });
    const dialog = await screen.findByRole("dialog");

    await waitFor(() => {
      expect(getBindingMock).toHaveBeenCalledTimes(1);
    });
    expect(mocks.runQuery).not.toHaveBeenCalled();
    expect(dialog).not.toHaveTextContent(
      "values in the data have no target value",
    );
  });
});
