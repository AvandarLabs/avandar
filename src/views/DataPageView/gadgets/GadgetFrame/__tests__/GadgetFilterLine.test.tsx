/** What a block says about the page's filters, and what it offers to do. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import { fireEvent, render, screen } from "@/test-utils";
import { makeStubDataSource } from "../../data/makeStubDataSource.testUtils";
import { GadgetFilterLine } from "../GadgetFilterLine";
import {
  A,
  B,
  C,
  COUNTY,
  FIELDS,
  makeChart,
  MAP,
  MONTH,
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
        return [
          {
            id,
            name: "Hospital beds",
            columns: [
              { name: "County", detectedDataType: "VARCHAR" },
              { name: "beds", detectedDataType: "BIGINT" },
            ],
          },
        ];
      },
    };
  },
);

const onChange = vi.fn();
const onChoose = vi.fn();
const onChangeFilter = vi.fn();
const data = makeStubDataSource({
  load: async () => {
    return { status: "empty" };
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(data.getFieldValues).mockResolvedValue({
    values: ["Alpine", "Kern"],
    hasMore: false,
  });
});

type LineOptions = {
  block: DataPageDocument.GadgetBlock;
  filters?: DataPageDocument.Filter[];
  mode: "edit" | "read";
  /** A page that cannot be edited: an edit view with no way to change. */
  isReadOnly?: boolean;
  isShowingResult?: boolean;
};

function renderLine({
  block,
  filters = [COUNTY],
  mode,
  isReadOnly = false,
  isShowingResult = true,
}: LineOptions) {
  const scope = BlockFilterScope.get({
    block,
    filters,
    choices: FilterChoices.fromDefaults([
      ...filters,
      ...(block.ownFilters ?? []),
    ]),
    fields: FIELDS,
  });
  const canChange = mode === "edit" && !isReadOnly;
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
      scope={scope}
      filters={filters}
      data={data}
      mode={mode}
      isShowingResult={isShowingResult}
      onChange={canChange ? onChange : undefined}
      onChoose={isReadOnly ? undefined : onChoose}
      onChangeFilter={canChange ? onChangeFilter : undefined}
    />,
    { wrapper: Wrapper },
  );
}

function _text(): string {
  return screen.queryByTestId("filter-line")?.textContent ?? "";
}

describe("what a block says", () => {
  it.each([
    {
      row: "no filter in use",
      block: makeChart({ datasetId: B }),
      filters: [{ ...COUNTY, defaults: [] }],
      author: "",
      reader: "",
      button: undefined,
    },
    {
      row: "no such field",
      block: makeChart({ datasetId: B }),
      author: "Not filtered by County. This data has no County.",
      reader: "Not filtered by County.",
      button: undefined,
    },
    {
      row: "same name, other data",
      block: makeChart({ datasetId: C }),
      author:
        "Not filtered by County. The County in Hospital beds isn't linked yet.",
      reader: "Not filtered by County.",
      button: "Filter this too",
    },
    {
      row: "turned off here",
      block: makeChart({ datasetId: A, changes: { pageFilters: "none" } }),
      author: "Not filtered by County. It is turned off for this block.",
      reader: "Not filtered by County.",
      button: "Turn on County",
    },
    {
      row: "only has totals",
      block: makeChart({
        datasetId: A,
        sql: `SELECT sum("cases") AS "cases" FROM "${A}" GROUP BY ALL`,
      }),
      author: "Not filtered by County. This block only has totals.",
      reader: "Not filtered by County.",
      button: undefined,
    },
    {
      row: "a map",
      block: MAP,
      author: "Not filtered by County. Maps don't follow filters yet.",
      reader: "Not filtered by County.",
      button: undefined,
    },
    {
      row: "a page filter on the field of its own filter",
      block: makeChart({
        datasetId: A,
        changes: { ownFilters: [{ ...OWN_COUNTY, defaults: [] }] },
      }),
      author: "Not filtered by the page's County. This block has its own.",
      reader: "Not filtered by the page's County.",
      button: undefined,
    },
  ])("$row", ({ block, filters, author, reader, button }) => {
    const chips = block.ownFilters ? "County, All" : "";
    const spoken = (text: string) => {
      return text.replace(/\s/g, "");
    };
    const edit = renderLine({ block, filters, mode: "edit" });
    expect(_text()).toContain(author);
    expect(spoken(_text())).toBe(
      spoken(`${chips}${author}${button?.replace(" County", "") ?? ""}`),
    );
    if (button) {
      expect(screen.getByRole("button", { name: button })).toBeVisible();
    }
    edit.unmount();

    renderLine({ block, filters, mode: "read" });
    expect(spoken(_text())).toBe(spoken(`${chips}${reader}`));
    if (button) {
      expect(screen.queryByRole("button", { name: button })).toBeNull();
    }
  });

  it("names several filters together when they share a reason", () => {
    renderLine({
      block: makeChart({ datasetId: B }),
      filters: [COUNTY, MONTH],
      mode: "edit",
    });
    expect(_text()).toContain("Not filtered by County or Month.");
    expect(_text()).toContain("This data has no County or Month.");
  });

  it("gives each filter its own line when the reasons differ", () => {
    renderLine({
      block: makeChart({
        datasetId: A,
        changes: { pageFilters: { except: ["month"] } },
      }),
      filters: [
        { ...COUNTY, targets: [{ datasetId: B, columnName: "county" }] },
        MONTH,
      ],
      mode: "edit",
    });
    expect(_text()).toContain("Not filtered by County.");
    expect(_text()).toContain("Not filtered by Month.");
    expect(_text()).not.toContain("County or Month");
  });

  it("names what a number follows only once its numbers are there", () => {
    const number: DataPageDocument.GadgetBlock = {
      id: "number",
      type: "gadget",
      kind: "number",
      settings: { query: { sql: `SELECT count(*) AS n FROM "${A}"` } },
    };
    const loading = renderLine({
      block: number,
      mode: "edit",
      isShowingResult: false,
    });
    expect(_text()).toBe("");
    loading.unmount();
    renderLine({ block: number, mode: "read" });
    expect(_text()).toBe("Kern");
  });
});

describe("what a block offers", () => {
  it.each([
    ["none" as const, { except: ["month"] }],
    [{ except: ["county", "month"] }, { except: ["month"] }],
  ])(
    "turns one filter on again and leaves the others",
    async (pageFilters, expected) => {
      renderLine({
        block: makeChart({ datasetId: A, changes: { pageFilters } }),
        filters: [COUNTY, MONTH],
        mode: "edit",
      });
      fireEvent.click(screen.getByRole("button", { name: "Turn on County" }));
      expect(onChange).toHaveBeenCalledWith({ pageFilters: expected });
    },
  );

  it("adds the other data to a filter that does not target it", async () => {
    renderLine({ block: makeChart({ datasetId: C }), mode: "edit" });
    fireEvent.click(screen.getByRole("button", { name: "Filter this too" }));
    expect(onChangeFilter).toHaveBeenCalledWith({
      ...COUNTY,
      targets: [...COUNTY.targets, { datasetId: C, columnName: "County" }],
    });
  });

  it("offers no change on a page that cannot be edited", async () => {
    const block = makeChart({
      datasetId: C,
      changes: {
        ownFilters: [
          { ...OWN_COUNTY, targets: [{ datasetId: C, columnName: "County" }] },
        ],
      },
    });
    renderLine({
      block,
      filters: [MONTH, COUNTY],
      mode: "edit",
      isReadOnly: true,
    });
    expect(_text()).toContain("Not filtered by");
    expect(screen.queryByRole("button")).toBeNull();
    fireEvent.click(screen.getByText("Kern"));
    expect(screen.queryByRole("option")).toBeNull();
  });

  it("shows why a filter was turned off where it cannot be turned on", () => {
    renderLine({
      block: makeChart({ datasetId: A, changes: { pageFilters: "none" } }),
      mode: "edit",
      isReadOnly: true,
    });
    expect(_text()).toContain(
      "Not filtered by County. It is turned off for this block.",
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("adds the other data to a block's own filter too", () => {
    const own = { ...OWN_COUNTY, defaults: ["Kern"] };
    renderLine({
      block: makeChart({ datasetId: C, changes: { ownFilters: [own] } }),
      filters: [],
      mode: "edit",
    });
    fireEvent.click(screen.getByRole("button", { name: "Filter this too" }));
    expect(onChangeFilter).toHaveBeenCalledWith({
      ...own,
      targets: [...own.targets, { datasetId: C, columnName: "County" }],
    });
  });

  it("gives a chip the whole name of its filter, in case it is cut", () => {
    renderLine({
      block: makeChart({ datasetId: A, changes: { ownFilters: [OWN_COUNTY] } }),
      filters: [],
      mode: "edit",
    });
    expect(screen.getByTitle("County")).toHaveTextContent("County");
  });

  it.each(["edit", "read"] as const)(
    "lets a block's own filter be changed, in %s mode",
    async (mode) => {
      renderLine({
        block: makeChart({
          datasetId: A,
          changes: { ownFilters: [OWN_COUNTY] },
        }),
        filters: [],
        mode,
      });
      fireEvent.click(screen.getByRole("button", { name: "County, Kern" }));
      fireEvent.click(await screen.findByRole("option", { name: "Alpine" }));
      expect(onChoose).toHaveBeenCalledWith("own", {
        in: ["Kern", "Alpine"],
      });
      expect(
        screen.queryByRole("button", { name: "Filter settings" }) !== null,
      ).toBe(mode === "edit");
    },
  );

  it("lets the author remove a block's own filter", async () => {
    renderLine({
      block: makeChart({ datasetId: A, changes: { ownFilters: [OWN_COUNTY] } }),
      filters: [],
      mode: "edit",
    });
    fireEvent.click(screen.getByRole("button", { name: "County, Kern" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Filter settings" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove filter" }));
    expect(onChange).toHaveBeenCalledWith({ ownFilters: undefined });
  });
});
