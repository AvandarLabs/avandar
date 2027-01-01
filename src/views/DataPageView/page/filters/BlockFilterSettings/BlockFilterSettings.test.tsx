/** The filters one block follows, as its settings change them. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import { makeStubDataSource } from "@/views/DataPageView/gadgets/data/makeStubDataSource.testUtils";
import { BlockFilterSettings } from "@/views/DataPageView/page/filters/BlockFilterSettings/BlockFilterSettings";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

const ids = vi.hoisted(() => {
  return { A: "00000000-0000-4000-8000-000000000001" };
});
const { A } = ids;

vi.mock("@tanstack/react-router", async (original) => {
  return {
    ...(await original<typeof import("@tanstack/react-router")>()),
    getRouteApi: () => {
      return {
        useRouteContext: () => {
          return { user: { id: "actor" } };
        },
      };
    },
  };
});
vi.mock("@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets", () => {
  return {
    useSetupDatasets: () => {
      return [
        {
          id: ids.A,
          name: "Cases",
          columns: [
            {
              name: "county",
              dataType: "varchar",
              detectedDataType: "VARCHAR",
            },
          ],
        },
      ];
    },
  };
});

const MONTH: DataPageDocument.Filter = {
  id: "month",
  label: "Month",
  targets: [{ datasetId: A, columnName: "month" }],
  mode: "select_multi",
  options: [],
  defaults: [],
};

function _chart({
  sql,
  more = {},
}: {
  sql: string;
  more?: Partial<DataPageDocument.GadgetBlock>;
}): DataPageDocument.GadgetBlock {
  return {
    id: "chart",
    type: "gadget",
    kind: "chart",
    settings: {
      query: { sql },
      columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
    },
    ...more,
  };
}

const CHART = _chart({ sql: `SELECT count(*) AS n FROM "${A}"` });
const onChange = vi.fn();
const data = makeStubDataSource({
  load: async () => {
    return { status: "empty" };
  },
});

beforeEach(() => {
  vi.clearAllMocks();
});

const PAGE_COUNTY: DataPageDocument.Filter = {
  ...MONTH,
  id: "county",
  label: "County",
  targets: [{ datasetId: A, columnName: "county" }],
};

function _renderSettings({
  block,
  filters = [MONTH],
  onAdded,
}: {
  block: DataPageDocument.GadgetBlock;
  filters?: DataPageDocument.Filter[];
  onAdded?: (filterId: string) => void;
}) {
  const client = new QueryClient();
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  }
  return render(
    <BlockFilterSettings
      block={block}
      filters={filters}
      data={data}
      onChange={onChange}
      onAdded={onAdded}
    />,
    { wrapper: Wrapper },
  );
}

it("adds a filter for this block alone, and leaves the page's filters as they are", async () => {
  _renderSettings({ block: CHART });
  fireEvent.click(screen.getByRole("button", { name: "Only for this block" }));
  fireEvent.click(await screen.findByRole("option", { name: /^county/ }));
  await waitFor(() => {
    expect(onChange).toHaveBeenCalled();
  });
  expect(onChange).toHaveBeenCalledWith({
    ownFilters: [
      expect.objectContaining({
        mode: "select_multi",
        targets: [{ datasetId: A, columnName: "county" }],
        defaults: [],
      }),
    ],
  });
});

async function _pickCounty(): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: "Only for this block" }));
  fireEvent.click(await screen.findByRole("option", { name: /^county/ }));
}

it("opens the block's own filter on a field instead of adding another", async () => {
  const onAdded = vi.fn();
  const own = { ...PAGE_COUNTY, id: "own", label: "Area" };
  _renderSettings({ block: { ...CHART, ownFilters: [own] }, onAdded });
  await _pickCounty();
  await waitFor(() => {
    expect(onAdded).toHaveBeenCalledWith("own");
  });
  expect(onChange).not.toHaveBeenCalled();
});

it("adds the block's own filter on a field that only the page filters", async () => {
  _renderSettings({ block: CHART, filters: [PAGE_COUNTY] });
  await _pickCounty();
  await waitFor(() => {
    expect(onChange).toHaveBeenCalledWith({
      ownFilters: [expect.objectContaining({ label: "county" })],
    });
  });
});

it.each([
  ["Follow Month", undefined, { except: ["month"] }],
  ["Follow Month", { except: ["month"] }, undefined],
  ["Follow page filters", undefined, "none"],
  ["Follow page filters", "none" as const, undefined],
])("switches %s from %o", async (name, pageFilters, expected) => {
  _renderSettings({ block: { ...CHART, pageFilters } });
  fireEvent.click(screen.getByRole("switch", { name }));
  expect(onChange).toHaveBeenCalledWith({ pageFilters: expected });
});

it.each([
  [`SELECT sum("c") / (SELECT sum("c") FROM "${A}") FROM "${A}"`, true],
  [`SELECT sum("c") FROM "${A}"`, false],
])("hints that a filter changes shares: %s", (sql, isShown) => {
  _renderSettings({ block: _chart({ sql }) });
  expect(
    screen.queryByText("Filtering changes what the shares are part of.") !==
      null,
  ).toBe(isShown);
});

it.each([
  ["embed", { url: "https://example.org" }],
  ["static_table", { rows: [["Kern"]], hasHeaderRow: false }],
])("hides filter settings for %s", (kind, settings) => {
  _renderSettings({ block: { ...CHART, kind, settings } });
  expect(screen.queryByText("Filters")).toBeNull();
});
