import { Model } from "@avandar/models";
import { beforeEach, vi } from "vitest";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { QueryClient } from "@tanstack/react-query";

const {
  /** Cached binding query key. */
  BINDINGS_QUERY_KEY,
  /** Cached column query key. */
  COLUMNS_QUERY_KEY,
  /** Binding catalog read. */
  bindingsGetAllMock,
  /** Code list catalog read. */
  codeListsGetAllMock,
  /** Column catalog read. */
  columnsGetAllMock,
  /** Individual local row read. */
  physicalGetMock,
  /** Batch local row read. */
  physicalBulkGetMock,
} = vi.hoisted(() => {
  return {
    BINDINGS_QUERY_KEY: ["DictionaryBindingClient", "getAll", "test"],
    COLUMNS_QUERY_KEY: [
      "DatasetColumnClient",
      "getAll",
      {
        where: { dataset_id: { in: ["33333333-3333-4333-8333-333333333333"] } },
      },
    ],
    bindingsGetAllMock: vi.fn(),
    codeListsGetAllMock: vi.fn(),
    columnsGetAllMock: vi.fn(),
    physicalGetMock: vi.fn(),
    physicalBulkGetMock: vi.fn(),
  };
});

vi.mock("@/db/dexie/AvaDexie", () => {
  return {
    AvaDexie: {
      DB: {
        LocalDataset: { get: physicalGetMock, bulkGet: physicalBulkGetMock },
      },
    },
  };
});

// Reads go through the real query cache, so a test can tell a read that
// serves invalidated rows from one that reads them again.
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  type QueryCache = Pick<QueryClient, "ensureQueryData" | "fetchQuery">;
  const toGetAll = (read: QueryCache["fetchQuery"]) => {
    return {
      getAll: (params: unknown) => {
        return read({
          queryKey: ["DatasetColumnClient", "getAll", params],
          queryFn: () => {
            return columnsGetAllMock(params);
          },
        });
      },
    };
  };
  return {
    DatasetColumnClient: {
      QueryKeys: {
        getAll: (params?: unknown) => {
          return params
            ? ["DatasetColumnClient", "getAll", params]
            : ["DatasetColumnClient", "getAll"];
        },
      },
      withCache: (queryClient: QueryCache) => {
        return {
          withEnsureQueryData: () => {
            return toGetAll(queryClient.ensureQueryData.bind(queryClient));
          },
          withFetchQuery: () => {
            return toGetAll(queryClient.fetchQuery.bind(queryClient));
          },
        };
      },
    },
  };
});

vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", () => {
  return {
    DictionaryBindingClient: {
      QueryKeys: {
        getAll: () => {
          return BINDINGS_QUERY_KEY;
        },
      },
      withCache: () => {
        return {
          withFetchQuery: () => {
            return { getAll: bindingsGetAllMock };
          },
        };
      },
    },
  };
});

vi.mock("@/clients/dataDictionaries/DataDictionaryCodeListClient", () => {
  return {
    DataDictionaryCodeListClient: {
      QueryKeys: {
        getAll: () => {
          return ["DataDictionaryCodeListClient", "getAll", "test"];
        },
      },
      withCache: () => {
        return {
          withFetchQuery: () => {
            return { getAll: codeListsGetAllMock };
          },
        };
      },
    },
  };
});

/** Dataset identity. */
export const DATASET_ID = "33333333-3333-4333-8333-333333333333" as Dataset.Id;
const WORKSPACE_ID = "44444444-4444-4444-8444-444444444444" as Workspace.Id;
const GENDER_ID = "11111111-1111-4111-8111-111111111111" as DatasetColumn.Id;
/** Code list identity. */
export const LIST_ID =
  "55555555-5555-4555-8555-555555555555" as DataDictionaryCodeList.Id;

/** Conversion lookup values. */
export const SEX_PAIRS: DataDictionaryCodeList.Pair[] = [
  { code: "1", label: "Male", acceptedSpellings: [], isMissing: false },
  { code: "2", label: "Female", acceptedSpellings: [], isMissing: false },
];

/** Saved column fixture. */
export const GENDER = Model.make("DatasetColumn", {
  id: GENDER_ID,
  datasetId: DATASET_ID,
  workspaceId: WORKSPACE_ID,
  createdAt: "2026-11-13T00:00:00.000Z",
  updatedAt: "2026-11-13T00:00:00.000Z",
  name: "GENDER",
  originalName: "GENDER",
  originalDataType: "BIGINT",
  detectedDataType: "BIGINT",
  dataType: "varchar",
  description: undefined,
  columnIdx: 0,
  dictionaryBindingId: undefined,
});

/** Creates a conversion binding. */
export function makeBinding(
  overrides: Partial<DictionaryBinding.T> = {},
): DictionaryBinding.T {
  return Model.make("DictionaryBinding", {
    id: "66666666-6666-4666-8666-666666666666" as DictionaryBinding.Id,
    workspaceId: WORKSPACE_ID,
    datasetId: DATASET_ID,
    datasetColumnId: GENDER_ID,
    dictionaryId: "77777777-7777-4777-8777-777777777777" as DataDictionary.Id,
    entryId: "88888888-8888-4888-8888-888888888888" as DataDictionaryEntry.Id,
    codeListId: LIST_ID,
    mode: "convert",
    direction: "decode",
    appliedDictionaryVersion: 1,
    createdAt: "2026-11-13T00:00:00.000Z",
    updatedAt: "2026-11-13T00:00:00.000Z",
    keepsOriginal: false,
    valueOverrides: [],
    pinnedPairs: undefined,
    pinnedIsOrdered: undefined,
    replacedDataType: "bigint",
    ...overrides,
  });
}

/** Creates the corresponding lookup code list. */
export function makeCodeList(
  pairs: DataDictionaryCodeList.Pair[],
): DataDictionaryCodeList.T {
  return Model.make("DataDictionaryCodeList", {
    id: LIST_ID,
    workspaceId: WORKSPACE_ID,
    dictionaryId: "77777777-7777-4777-8777-777777777777" as DataDictionary.Id,
    name: "Sex (1/2)",
    isOrdered: false,
    pairs,
    createdAt: "2026-11-13T00:00:00.000Z",
    updatedAt: "2026-11-13T00:00:00.000Z",
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  AvaQueryClient.clear();
  columnsGetAllMock.mockResolvedValue([GENDER]);
  bindingsGetAllMock.mockResolvedValue([]);
  codeListsGetAllMock.mockResolvedValue([]);
  physicalBulkGetMock.mockImplementation(async (ids: string[]) => {
    return ids.map(() => {
      return undefined;
    });
  });
  physicalGetMock.mockResolvedValue(undefined);
});

export {
  BINDINGS_QUERY_KEY,
  COLUMNS_QUERY_KEY,
  bindingsGetAllMock,
  codeListsGetAllMock,
  columnsGetAllMock,
  physicalGetMock,
  physicalBulkGetMock,
};
