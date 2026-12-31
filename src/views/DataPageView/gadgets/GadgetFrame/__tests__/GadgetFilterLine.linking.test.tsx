/** "Filter this too" never adds a field that another filter already targets. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import { fireEvent, render, screen } from "@/test-utils";
import { makeStubDataSource } from "../../data/makeStubDataSource.testUtils";
import { GadgetFilterLine } from "../GadgetFilterLine";
import {
  B,
  C,
  COUNTY,
  FIELDS,
  makeChart,
  OWN_COUNTY,
} from "./GadgetFilterLine.fixtures";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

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
vi.mock(
  "@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets",
  async () => {
    const { C: id } = await import("./GadgetFilterLine.fixtures");
    return {
      useSetupDatasets: () => {
        const columns = [{ name: "County", detectedDataType: "VARCHAR" }];
        return [{ id, name: "Hospital beds", columns }];
      },
    };
  },
);

const onChangeFilter = vi.fn();
const data = makeStubDataSource({
  load: async () => {
    return { status: "empty" };
  },
});

/** A filter on the county field of the block's data. */
const HERE = {
  ...COUNTY,
  id: "here",
  label: "Area",
  targets: [{ datasetId: C, columnName: "County" }],
};

/** A second filter by county from data that the block does not read. */
const REGION = {
  ...COUNTY,
  id: "region",
  label: "Region",
  targets: [{ datasetId: B, columnName: "county" }],
};

beforeEach(() => {
  vi.clearAllMocks();
});

/** Draws the lines of a chart on the data that has an unlinked county field. */
function _renderLine({
  filters = [],
  ownFilters,
}: {
  filters?: DataPageDocument.Filter[];
  ownFilters?: DataPageDocument.Filter[];
}) {
  const block = makeChart({ datasetId: C, changes: { ownFilters } });
  const choices = FilterChoices.fromDefaults([
    ...filters,
    ...(ownFilters ?? []),
  ]);
  const client = new QueryClient();
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  }
  return render(
    <GadgetFilterLine
      block={block}
      currentBlock={block}
      scope={BlockFilterScope.get({ block, filters, choices, fields: FIELDS })}
      filters={filters}
      data={data}
      mode="edit"
      isShowingResult
      onChange={vi.fn()}
      onChangeFilter={onChangeFilter}
    />,
    { wrapper: Wrapper },
  );
}

it.each([
  { scope: "page's", options: { filters: [COUNTY, HERE] } },
  { scope: "block's own", options: { ownFilters: [OWN_COUNTY, HERE] } },
])(
  "offers no link to a field another of the $scope filters targets",
  ({ options }) => {
    _renderLine(options);
    expect(screen.getByTestId("filter-line")).toHaveTextContent(
      "The County in Hospital beds isn't linked yet.",
    );
    expect(screen.queryByRole("button", { name: /too$/ })).toBeNull();
  },
);

it("withdraws the other button once one filter takes the field", () => {
  const before = _renderLine({ filters: [COUNTY, REGION] });
  fireEvent.click(screen.getByRole("button", { name: "Filter County too" }));
  const linked = onChangeFilter.mock.calls[0]![0];
  expect(linked.targets).toEqual([
    ...COUNTY.targets,
    { datasetId: C, columnName: "County" },
  ]);
  before.unmount();

  _renderLine({ filters: [linked, REGION] });
  expect(screen.getByTestId("filter-line")).toHaveTextContent(
    "The Region in Hospital beds isn't linked yet.",
  );
  expect(screen.queryByRole("button", { name: /too$/ })).toBeNull();
});

it.each([
  {
    filter: "a page filter",
    other: "the block's own",
    options: { filters: [COUNTY], ownFilters: [HERE] },
  },
  {
    filter: "the block's own filter",
    other: "a page filter",
    options: { filters: [HERE], ownFilters: [OWN_COUNTY] },
  },
])(
  "still offers to link $filter to a field that only $other one targets",
  ({ options }) => {
    _renderLine(options);
    expect(
      screen.getByRole("button", { name: "Filter this too" }),
    ).toBeVisible();
  },
);
