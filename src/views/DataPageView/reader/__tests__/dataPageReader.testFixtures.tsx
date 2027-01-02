import { noop } from "@avandar/utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { render } from "@/test-utils";
import { makeStubDataSource } from "../../gadgets/data/makeStubDataSource.testUtils";
import { DataPageReader } from "../DataPageReader/DataPageReader";
import { useFilterChoices } from "../useFilterChoices/useFilterChoices";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type {
  GadgetDataSource,
  GadgetLoad,
} from "../../gadgets/GadgetDataSource.types";
import type { ComponentProps, ReactNode } from "react";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@tanstack/react-router")>()),
    getRouteApi: () => {
      return {
        useRouteContext: () => {
          return { user: undefined };
        },
      };
    },
  };
});

/** Controls the measured viewport width of the reader. */
const pageWidth = vi.hoisted(() => {
  return { current: 0 };
});

export { pageWidth };

vi.mock("@mantine/hooks", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@mantine/hooks")>()),
    useElementSize: () => {
      return { ref: noop, width: pageWidth.current, height: 0 };
    },
  };
});

vi.mock("../../gadgets/ChartGadget/ChartGadgetWidget", () => {
  return {
    ChartGadgetWidget: () => {
      return null;
    },
  };
});

/** Provides a number gadget with a ready result. */
export const READY_NUMBER = {
  id: "number",
  type: "gadget",
  kind: "number",
  settings: { query: { sql: "SELECT 42" } },
} satisfies DataPageDocument.GadgetBlock;

const READY = async (): Promise<GadgetLoad> => {
  return {
    status: "ready",
    result: {
      type: "rows",
      rows: {
        id: uuid<QueryResult.Id>(),
        columns: [{ name: "Count", dataType: "bigint" }],
        data: [{ Count: 42 }],
        numRows: 1,
      },
    },
  };
};

/** Identifies the main county dataset. */
export const COUNTY_DATASET = "00000000-0000-4000-8000-000000000001";

const OTHER_DATASET = "00000000-0000-4000-8000-000000000002";

/** Provides the author’s preselected county filter. */
export const COUNTY = {
  id: "county",
  label: "County",
  targets: [{ datasetId: COUNTY_DATASET, columnName: "county" }],
  mode: "select_single",
  options: [],
  defaults: ["Kern"],
} satisfies DataPageDocument.Filter;

/** Provides a chart-specific county filter. */
export const OWN_COUNTY = {
  ...COUNTY,
  /** Distinguishes the chart filter from the page filter. */
  id: "own-county",
};

/** Provides the page’s main chart gadget. */
export const CHART = {
  id: "county-chart",
  name: "Cases by county",
  type: "gadget",
  kind: "chart",
  settings: {
    query: { sql: `SELECT county FROM "${COUNTY_DATASET}"` },
    columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
  },
} satisfies DataPageDocument.GadgetBlock;

/** Provides a chart targeting the second county dataset. */
export const OTHER_CHART: DataPageDocument.GadgetBlock = {
  ...CHART,
  id: "other-chart",
  name: "Other cases",
  settings: {
    ...CHART.settings,
    query: { sql: `SELECT county FROM "${OTHER_DATASET}"` },
  },
};

/** Provides filters for reader capacity tests. */
export const NINE_FILTERS = Array.from({ length: 9 }, (_, index) => {
  return { ...COUNTY, id: `filter-${index + 1}`, label: `Filter ${index + 1}` };
});

/** Provides reader state and forwards caller choices. */
export function ControlledReader({
  document,
  data,
  tileId,
}: Readonly<{
  document: DataPageDocument.T;
  data: GadgetDataSource;
  tileId?: string;
}>): ReactNode {
  const { choices, setChoices } = useFilterChoices(document);
  return (
    <DataPageReader
      document={document}
      data={data}
      mode="read"
      choices={choices}
      onChoicesChange={setChoices}
      tileId={tileId}
    />
  );
}

/** Mounts a reader with live filter choice state. */
export function renderFilterReader({
  document,
  tileId,
}: Readonly<{ document: DataPageDocument.T; tileId?: string }>): ReturnType<
  typeof render
> & { data: ReturnType<typeof makeStubDataSource> } {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const data = makeStubDataSource({
    load: async () => {
      return {
        status: "ready",
        result: {
          type: "rows",
          rows: {
            id: uuid<QueryResult.Id>(),
            columns: [{ name: "county", dataType: "varchar" }],
            data: [{ county: "Kern" }, { county: "Alpine" }],
            numRows: 2,
          },
        },
      };
    },
  });
  vi.mocked(data.getFields).mockResolvedValue({
    datasets: { [COUNTY_DATASET]: ["county"], [OTHER_DATASET]: ["county"] },
    caseTypes: {},
  });
  vi.mocked(data.getFieldValues).mockResolvedValue({
    values: ["Kern", "Alpine"],
    hasMore: false,
  });
  return {
    data,
    ...render(<ControlledReader {...{ document, data, tileId }} />, {
      wrapper: ({ children }: Readonly<{ children: ReactNode }>) => {
        return (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        );
      },
    }),
  };
}

/** Mounts a reader with the supplied document blocks. */
export function renderReader({
  blocks,
  props = {},
}: Readonly<{
  blocks: DataPageDocument.Block[];
  props?: Partial<ComponentProps<typeof DataPageReader>>;
}>): ReturnType<typeof render> {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <DataPageReader
      document={{
        ...DataPageDocument.makeEmpty(),
        header: { title: "Weekly update" },
        blocks,
      }}
      data={makeStubDataSource({ load: READY })}
      mode="read"
      choices={{}}
      onChoicesChange={noop}
      {...props}
    />,
    {
      wrapper: ({ children }: Readonly<{ children: ReactNode }>) => {
        return (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        );
      },
    },
  );
}
