import { beforeEach, vi } from "vitest";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { makeGadgetDataRequestFromBlock } from "../makeGadgetDataRequestFromBlock";
import { createLiveGadgetDataSource } from "./createLiveGadgetDataSource";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Mocked workspace services and observations. */
const mocks = vi.hoisted(() => {
  return {
    online: true,
    datasets: vi.fn(),
    columns: vi.fn(),
    map: vi.fn(),
    reasons: vi.fn(),
    query: vi.fn(),
    distinct: vi.fn(),
    logError: vi.fn(),
    session: vi.fn(),
    subscribe: vi.fn(),
  };
});

export { mocks };

vi.mock("@/clients/AuthClient/AuthClient", () => {
  return {
    AuthClient: {
      getCurrentSession: mocks.session,
      onAuthStateChange: mocks.subscribe,
    },
  };
});

vi.mock("@avandar/browser-utils", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@avandar/browser-utils")>()),
    getIsOnline: () => {
      return mocks.online;
    },
  };
});

vi.mock(
  "@/clients/queries/ColumnDistinctValues/runColumnDistinctValuesQuery/runColumnDistinctValuesQuery",
  () => {
    return { runColumnDistinctValuesQuery: mocks.distinct };
  },
);

vi.mock("@/utils/Logger", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/utils/Logger")>();
  return { Logger: { ...original.Logger, error: mocks.logError } };
});

vi.mock(
  "@/clients/datasets/DatasetClient/DatasetClient",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("@/clients/datasets/DatasetClient/DatasetClient")
      >();
    return {
      DatasetClient: { ...original.DatasetClient, getAll: mocks.datasets },
    };
  },
);

vi.mock("@/clients/datasets/DatasetColumnClient", async (importOriginal) => {
  const original =
    await importOriginal<
      typeof import("@/clients/datasets/DatasetColumnClient")
    >();
  return {
    DatasetColumnClient: {
      ...original.DatasetColumnClient,
      getAll: mocks.columns,
    },
  };
});

vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", async (importOriginal) => {
  const original =
    await importOriginal<
      typeof import("@/clients/maps/AvaMapClient/AvaMapClient")
    >();
  return { AvaMapClient: { ...original.AvaMapClient, getById: mocks.map } };
});

vi.mock(
  "@/clients/workspaces/getMissingSourceReasons/getMissingSourceReasons",
  () => {
    return { getMissingSourceReasons: mocks.reasons };
  },
);

vi.mock(
  "@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata",
  () => {
    return { runStructuredQueryWithMetadata: mocks.query };
  },
);

/** The first test source ID. */
export const A = "00000000-0000-4000-8000-000000000001";

/** The second test source ID. */
export const B = "00000000-0000-4000-8000-000000000002";

/** Workspace used by the test data source. */
export const workspaceId =
  "00000000-0000-4000-8000-000000000003" as Workspace.Id;

/** Offline cache key for the test account and workspace. */
export const COLUMN_CACHE_KEY = [
  ...DatasetColumnClient.QueryKeys.getAll(),
  "offline-page-columns",
  "account-a",
  workspaceId,
];

/** Data source under test. */
export const source = createLiveGadgetDataSource({ workspaceId });

/** Loads one test gadget without filters. */
export function _load(
  block: Pick<DataPageDocument.GadgetBlock, "kind" | "settings">,
): ReturnType<typeof source.load> {
  return source.load(makeGadgetDataRequestFromBlock(block), []);
}

/** Builds a chart for the supplied SQL. */
export function _chart(sql: string): DataPageDocument.GadgetBlock {
  return {
    id: "block",
    type: "gadget",
    kind: "chart",
    settings: {
      query: { sql },
      columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
    },
  };
}

/** Builds a map gadget for the test source. */
export function _map(): DataPageDocument.GadgetBlock {
  return {
    id: "block",
    type: "gadget",
    kind: "map",
    settings: {
      mapId: A,
      view: { type: "saved" },
      showLegend: true,
      isInteractive: true,
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  AvaQueryClient.clear();
  mocks.online = true;
  mocks.session.mockResolvedValue({ user: { id: "account-a" } });
  mocks.subscribe.mockReturnValue({ unsubscribe: vi.fn() });
  mocks.datasets.mockResolvedValue([]);
  mocks.columns.mockResolvedValue([]);
  mocks.reasons.mockResolvedValue(new Map());
});

/** Filter restricting county results to Kern. */
export const KERN = {
  /** ID of the county filter. */
  filterId: "county",
  /** Display label for the county filter. */
  label: "County",
  /** Dataset column the filter reads. */
  target: { datasetId: A, columnName: "county" },
  /** Rows retained by the filter. */
  test: { in: ["Kern"] },
};

/** Catalog column used for county filters. */
export const COUNTY_COLUMN = {
  /** Dataset containing the column. */
  datasetId: A,
  /** Column name used by queries. */
  name: "county",
  /** Stored type of the column. */
  dataType: "varchar",
  /** Detected source column type. */
  detectedDataType: "VARCHAR",
};
