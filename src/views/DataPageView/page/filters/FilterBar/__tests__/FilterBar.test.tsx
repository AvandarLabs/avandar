/** Exercises the filter bar as an author and a reader use it. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@/test-utils";
import { makeStubDataSource } from "@/views/DataPageView/gadgets/data/makeStubDataSource.testUtils";
import { FilterBar } from "@/views/DataPageView/page/filters/FilterBar/FilterBar";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ComponentProps, ReactNode } from "react";

const A = "00000000-0000-4000-8000-000000000001";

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
          id: A,
          name: "Cases",
          columns: [
            { name: "county", dataType: "varchar", detectedDataType: "VARCHAR" },
            { name: "month", dataType: "date", detectedDataType: "DATE" },
            { name: "tags", dataType: "varchar", detectedDataType: "LIST" },
          ],
        },
      ];
    },
  };
});

const COUNTIES = [
  "Alpine",
  "Kern",
  ...Array.from({ length: 56 }, (_, index) => {
    return `County ${index + 1}`;
  }),
];

const COUNTY: DataPageDocument.Filter = {
  id: "f1",
  label: "County",
  targets: [{ datasetId: A, columnName: "county" }],
  mode: "select_multi",
  options: [],
  defaults: [],
};

const NINE_FILTERS: DataPageDocument.Filter[] = Array.from(
  { length: 9 },
  (_, index) => {
    return {
      ...COUNTY,
      id: `f${index + 1}`,
      label: `Filter ${index + 1}`,
    };
  },
);

const data = makeStubDataSource({
  load: async () => {
    return { status: "empty" };
  },
});

const onAdd = vi.fn();
const onChange = vi.fn();
const onRemove = vi.fn();
const onChoose = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(data.getFieldValues).mockImplementation(async ({ limit }) => {
    return {
      values: COUNTIES.slice(0, limit),
      hasMore: COUNTIES.length > limit,
    };
  });
});

const props: ComponentProps<typeof FilterBar> = {
  filters: [COUNTY],
  choices: {},
  data,
  onChoose,
  editing: {
    onAdd,
    onChange,
    onRemove,
    getSources: () => {
      return { datasetIds: [A], caseTypeIds: [], mapIds: [] };
    },
  },
  countUnfollowed: () => {
    return 0;
  },
};

function _wrapper({ children }: { children: ReactNode }): ReactNode {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function _render(overrides: Partial<ComponentProps<typeof FilterBar>> = {}) {
  return render(<FilterBar {...props} {...overrides} />, {
    wrapper: _wrapper,
  });
}

it("adds a filter by choosing a field, with values from the data", async () => {
  _render();
  fireEvent.click(screen.getByRole("button", { name: "Add page filter" }));
  expect(
    await screen.findByText("Filter this page by"),
  ).toBeInTheDocument();
  expect(screen.getByText("Cases")).toBeInTheDocument();
  const county = await screen.findByRole("option", { name: /^county/ });
  await waitFor(() => {
    return expect(county).toHaveTextContent("Alpine, Kern, County 1");
  });
  expect(screen.queryByRole("option", { name: /^tags/ })).toBeNull();
  fireEvent.click(county);
  await waitFor(() => {
    return expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "select_multi",
        options: [],
        defaults: [],
      }),
    );
  });
});

it("names the choice on the chip, never All while something is chosen", () => {
  const { rerender } = _render();
  expect(screen.getByRole("button", { name: "County, All" })).toBeVisible();
  rerender(<FilterBar {...props} choices={{ f1: { in: ["Kern"] } }} />);
  expect(screen.getByRole("button", { name: "County, Kern" })).toBeVisible();
  expect(screen.queryByText("All")).not.toBeInTheDocument();
  expect(screen.getByRole("group", { name: "Page filters" })).toBeVisible();
});

it.each([
  [{ in: ["Kern", "Alpine"] }, "Kern, Alpine"],
  [{ in: ["Kern", "Alpine", "Yolo"] }, "3 chosen"],
  [{ contains: "fever" }, 'contains "fever"'],
  [{ from: "2020-11-01", to: "2020-12-31" }, "Nov 1, 2020 to Dec 31, 2020"],
  [{ from: "2020-11-01" }, "From Nov 1, 2020"],
  [{ to: "2020-12-31" }, "Until Dec 31, 2020"],
])("words the choice %j", (test, text) => {
  _render({ choices: { f1: test } });
  expect(
    screen.getByRole("button", { name: `County, ${text}` }),
  ).toBeVisible();
});

it("clears one filter from its chip", async () => {
  _render({ choices: { f1: { in: ["Kern"] } } });
  fireEvent.click(screen.getByRole("button", { name: "Clear County" }));
  expect(onChoose).toHaveBeenCalledWith("f1", undefined);
});

it("says once how many blocks did not change", async () => {
  _render({
    countUnfollowed: () => {
      return 2;
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "County, All" }));
  fireEvent.click(await screen.findByRole("option", { name: "Kern" }));
  expect(onChoose).toHaveBeenCalledWith("f1", { in: ["Kern"] });
  expect(
    screen.getAllByRole("status").map((status) => {
      return status.textContent;
    }),
  ).toEqual(["County is Kern. 2 blocks did not change."]);
});

it.each([
  ["clear", "Clear filters"],
  ["reset", "Reset"],
] as const)("goes back with %s", async (label, name) => {
  const onReset = vi.fn();
  const { rerender } = _render();
  expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  rerender(<FilterBar {...props} reset={{ label, onReset }} />);
  fireEvent.click(screen.getByRole("button", { name }));
  expect(onReset).toHaveBeenCalledOnce();
});

it("keeps filters in use on screen when the bar may show only two lines", async () => {
  _render({
    filters: NINE_FILTERS,
    choices: { f9: { in: ["Kern"] } },
    maxLines: 2,
  });
  const chips = screen.getAllByRole("button", { name: /^Filter \d, / });
  expect(chips[0]).toHaveAccessibleName("Filter 9, Kern");
  expect(chips).toHaveLength(3);
  fireEvent.click(screen.getByRole("button", { name: /^\d more$/ }));
  expect(
    screen.getAllByRole("button", { name: /^Filter \d, / }),
  ).toHaveLength(9);
});

it("shows the start note and the settings only to the author", async () => {
  const { editing: _editing, ...readerProps } = props;
  render(<FilterBar {...readerProps} />, { wrapper: _wrapper });
  fireEvent.click(screen.getByRole("button", { name: "County, All" }));
  expect(
    await screen.findByRole("option", { name: "Kern" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByText("Readers start with what you choose here."),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Filter settings" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Add page filter" }),
  ).not.toBeInTheDocument();
});

it("renames, changes the kind of, and removes a filter", async () => {
  _render();
  fireEvent.click(screen.getByRole("button", { name: "County, All" }));
  expect(
    await screen.findByText("Readers start with what you choose here."),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Filter settings" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
    target: { value: "County!" },
  });
  expect(onChange).toHaveBeenLastCalledWith({ ...COUNTY, label: "County!" });
  expect(screen.queryByRole("radio", { name: "Dates" })).toBeNull();
  fireEvent.click(screen.getByRole("radio", { name: "One value" }));
  expect(onChange).toHaveBeenLastCalledWith({
    ...COUNTY,
    mode: "select_single",
  });
  fireEvent.click(screen.getByRole("button", { name: "Remove filter" }));
  expect(onRemove).toHaveBeenCalledWith("f1");
  expect(
    screen.getByRole("button", { name: "Add page filter" }),
  ).toHaveFocus();
});

it("opens with the arrow key and returns to the chip on Escape", async () => {
  _render();
  const chip = screen.getByRole("button", { name: "County, All" });
  chip.focus();
  fireEvent.keyDown(chip, { key: "ArrowDown" });
  const search = await screen.findByRole("combobox", { name: "Search County" });
  await waitFor(() => {
    return expect(search).toHaveFocus();
  });
  await screen.findByRole("option", { name: "Alpine" });
  fireEvent.keyDown(search, { key: "ArrowDown", code: "ArrowDown" });
  fireEvent.keyDown(search, { key: "ArrowDown", code: "ArrowDown" });
  fireEvent.keyDown(search, { key: " " });
  expect(onChoose).toHaveBeenLastCalledWith("f1", { in: ["Kern"] });
  fireEvent.keyDown(search, { key: "Escape" });
  await waitFor(() => {
    return expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });
  expect(chip).toHaveFocus();
});

it("closes after one value is chosen", async () => {
  _render({ filters: [{ ...COUNTY, mode: "select_single" }] });
  const chip = screen.getByRole("button", { name: "County, All" });
  fireEvent.click(chip);
  fireEvent.click(await screen.findByRole("option", { name: "Kern" }));
  expect(onChoose).toHaveBeenCalledWith("f1", { in: ["Kern"] });
  await waitFor(() => {
    return expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });
  expect(chip).toHaveFocus();
});

it("offers 100 values, and none that is empty", async () => {
  const options = [
    "",
    ...Array.from({ length: 600 }, (_, index) => {
      return `Value ${index}`;
    }),
  ];
  _render({ filters: [{ ...COUNTY, options }] });
  fireEvent.click(screen.getByRole("button", { name: "County, All" }));
  expect(await screen.findAllByRole("option")).toHaveLength(100);
  expect(screen.getByText("Type to find more")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", { name: "Search County" }), {
    target: { value: "Value 599" },
  });
  expect(screen.getAllByRole("option")).toHaveLength(1);
});

it("says when values cannot load, and tries again", async () => {
  vi.mocked(data.getFieldValues).mockRejectedValueOnce(new Error("offline"));
  _render();
  fireEvent.click(screen.getByRole("button", { name: "County, All" }));
  expect(
    await screen.findByText(/The values of County could not load\./),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(
    await screen.findByRole("option", { name: "Kern" }),
  ).toBeInTheDocument();
});

it("applies typed text after typing stops", async () => {
  _render({
    filters: [{ ...COUNTY, mode: "contains", default: "" }],
  });
  fireEvent.click(screen.getByRole("button", { name: "County, All" }));
  const input = await screen.findByRole("textbox", { name: "Contains" });
  fireEvent.change(input, { target: { value: "fev" } });
  fireEvent.change(input, { target: { value: "fever" } });
  await waitFor(() => {
    return expect(onChoose).toHaveBeenCalledWith("f1", { contains: "fever" });
  });
  expect(onChoose).toHaveBeenCalledOnce();
});

it("takes a date range with either end left empty", async () => {
  _render({ filters: [{ ...COUNTY, mode: "date_range" }] });
  fireEvent.click(screen.getByRole("button", { name: "County, All" }));
  fireEvent.change(await screen.findByLabelText("From"), {
    target: { value: "2020-11-01" },
  });
  expect(onChoose).toHaveBeenLastCalledWith("f1", { from: "2020-11-01" });
  expect(screen.getByLabelText("Until")).toBeInTheDocument();
});

it("only says what is chosen on a page that cannot be edited", async () => {
  const {
    editing: _editing,
    onChoose: _onChoose,
    ...readOnlyProps
  } = props;
  render(<FilterBar {...readOnlyProps} choices={{ f1: { in: ["Kern"] } }} />, {
    wrapper: _wrapper,
  });
  const bar = screen.getByRole("group", { name: "Page filters" });
  expect(bar).toHaveTextContent("County, Kern");
  fireEvent.click(within(bar).getByText("Kern"));
  expect(screen.queryByRole("option")).not.toBeInTheDocument();
  expect(within(bar).queryByRole("button")).not.toBeInTheDocument();
});

it("takes no space with no filters and nothing with data", () => {
  const { container } = _render({
    filters: [],
    editing: {
      ...props.editing!,
      getSources: () => {
        return { datasetIds: [], caseTypeIds: [], mapIds: [] };
      },
    },
  });
  expect(within(container).queryByRole("group")).not.toBeInTheDocument();
  expect(within(container).queryByRole("button")).not.toBeInTheDocument();
});
