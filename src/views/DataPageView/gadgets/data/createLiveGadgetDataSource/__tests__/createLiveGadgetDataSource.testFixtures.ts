import { beforeEach, vi } from "vitest";
import { makeGadgetDataRequestFromBlock } from "../../makeGadgetDataRequestFromBlock";
import { createLiveGadgetDataSource } from "../createLiveGadgetDataSource";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Mocks the workspace services used by gadget data loading. */
const mocks = vi.hoisted(() => {
  return {
    datasets: vi.fn(),
    columns: vi.fn(),
    map: vi.fn(),
    reasons: vi.fn(),
    query: vi.fn(),
    distinct: vi.fn(),
    logError: vi.fn(),
  };
});

export { mocks };

vi.mock(
  "@/clients/queries/ColumnDistinctValues/runColumnDistinctValuesQuery/runColumnDistinctValuesQuery",
  () => {
    return { runColumnDistinctValuesQuery: mocks.distinct };
  },
);

vi.mock("@/utils/Logger", () => {
  return { Logger: { error: mocks.logError } };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: { getAll: mocks.datasets },
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: { getAll: mocks.columns },
  };
});

vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return {
    AvaMapClient: { getById: mocks.map },
  };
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

/** Identifies the first source dataset. */
export const A = "00000000-0000-4000-8000-000000000001";

/** Identifies the second source dataset. */
export const B = "00000000-0000-4000-8000-000000000002";

/** Identifies the gadget test workspace. */
export const workspaceId =
  "00000000-0000-4000-8000-000000000003" as Workspace.Id;

/** Provides the gadget data source under test. */
export const source = createLiveGadgetDataSource({ workspaceId });

/** Loads the query request built from the supplied gadget. */
export function load(
  block: Pick<DataPageDocument.GadgetBlock, "kind" | "settings">,
): ReturnType<typeof source.load> {
  return source.load(makeGadgetDataRequestFromBlock(block), []);
}

/** Creates an editable chart with the supplied SQL. */
export function makeChart(sql: string): DataPageDocument.GadgetBlock {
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

/** Creates the fixture map gadget. */
export function map(): DataPageDocument.GadgetBlock {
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
  mocks.datasets.mockResolvedValue([]);
  mocks.columns.mockResolvedValue([]);
  mocks.reasons.mockResolvedValue(new Map());
});
