/** Exercises the filter bar as an author and a reader use it. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@/test-utils";
import { makeStubDataSource } from "@/views/DataPageView/gadgets/data/makeStubDataSource.testUtils";
import { FilterBar } from "@/views/DataPageView/page/filters/FilterBar/FilterBar";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ComponentProps, ReactNode } from "react";

const A = "00000000-0000-4000-8000-000000000001";

const datasetColumns = vi.hoisted(() => {
  return {
    current: [] as Array<{
      name: string;
      dataType: string;
      detectedDataType: string;
    }>,
  };
});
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
      return [{ id: A, name: "Cases", columns: datasetColumns.current }];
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
  datasetColumns.current = [
    { name: "county", dataType: "varchar", detectedDataType: "VARCHAR" },
    { name: "month", dataType: "date", detectedDataType: "DATE" },
    { name: "tags", dataType: "varchar", detectedDataType: "LIST" },
  ];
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
  await waitFor(() => {
    return expect(onChoose).toHaveBeenLastCalledWith("f1", {
      from: "2020-11-01",
    });
  });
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

afterEach(() => {
  vi.unstubAllGlobals();
});

/** A bar whose filters and choices change as the page's would. */
function _StatefulBar({
  initialFilters = [COUNTY],
  initialChoices = {},
  ...overrides
}: Partial<ComponentProps<typeof FilterBar>> & {
  initialFilters?: DataPageDocument.Filter[];
  initialChoices?: ComponentProps<typeof FilterBar>["choices"];
}): ReactNode {
  const [filters, setFilters] = useState(initialFilters);
  const [choices, setChoices] = useState(initialChoices);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setChoices(initialChoices);
        }}
      >
        Undo
      </button>
      <FilterBar
        {...props}
        {...overrides}
        filters={filters}
        choices={choices}
        onChoose={(filterId, test) => {
          setChoices((current) => {
            const { [filterId]: _previous, ...others } = current;
            return test ? { ...others, [filterId]: test } : others;
          });
        }}
        reset={
          Object.keys(choices).length > 0
            ? {
                label: "clear",
                onReset: () => {
                  setChoices({});
                },
              }
            : undefined
        }
        editing={{
          ...props.editing!,
          onAdd: (filter) => {
            setFilters((current) => {
              return [...current, filter];
            });
          },
          onRemove: (filterId) => {
            setFilters((current) => {
              return current.filter(({ id }) => {
                return id !== filterId;
              });
            });
          },
        }}
      />
    </>
  );
}

function _renderStateful(
  options: ComponentProps<typeof _StatefulBar> = {},
) {
  return render(<_StatefulBar {...options} />, { wrapper: _wrapper });
}

async function _openChip(name = "County, All"): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name }));
  await screen.findByRole("dialog");
}

async function _sleep(ms: number): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  });
}

it("gives each popover its own width and name", async () => {
  _render();
  await _openChip();
  const dialog = screen.getByRole("dialog", { name: "County" });
  expect(dialog.style.width).toBe("var(--filter-popover-width)");
  fireEvent.click(screen.getByRole("button", { name: "Add page filter" }));
  expect(
    await screen.findByRole("dialog", { name: "Filter this page by" }),
  ).toBeInTheDocument();
});

it("keeps focus in the popover as settings open and close", async () => {
  _render();
  await _openChip();
  const settings = screen.getByRole("button", { name: "Filter settings" });
  settings.focus();
  fireEvent.click(settings);
  expect(screen.getByRole("button", { name: "Back" })).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(
    screen.getByRole("button", { name: "Filter settings" }),
  ).toHaveFocus();
});

it("moves focus to the first chip after clearing every filter", () => {
  _renderStateful({ initialChoices: { f1: { in: ["Kern"] } } });
  const clear = screen.getByRole("button", { name: "Clear filters" });
  clear.focus();
  fireEvent.click(clear);
  expect(screen.getByRole("button", { name: "County, All" })).toHaveFocus();
  expect(screen.getByRole("status")).toHaveTextContent("Filters cleared.");
});

it("moves focus to the first chip that was hidden", () => {
  _render({ filters: NINE_FILTERS, maxLines: 2 });
  const more = screen.getByRole("button", { name: "6 more" });
  more.focus();
  fireEvent.click(more);
  expect(
    screen.getByRole("button", { name: "Filter 4, All" }),
  ).toHaveFocus();
});

it("moves focus to the search after trying again", async () => {
  vi.mocked(data.getFieldValues).mockRejectedValueOnce(new Error("offline"));
  _render();
  await _openChip();
  const retry = await screen.findByRole("button", { name: "Try again" });
  retry.focus();
  fireEvent.click(retry);
  expect(
    screen.getByRole("combobox", { name: "Search County" }),
  ).toHaveFocus();
});

/** Makes the next count of a field's values wait until it is answered. */
function _holdTheCount(): () => Promise<void> {
  const answers: Array<() => void> = [];
  vi.mocked(data.getFieldValues).mockImplementation(async ({ limit }) => {
    if (limit === 500) {
      await new Promise<void>((resolve) => {
        answers.push(resolve);
      });
    }
    return { values: COUNTIES.slice(0, limit), hasMore: false };
  });
  return async () => {
    await act(async () => {
      for (const answer of answers) {
        answer();
      }
    });
  };
}

async function _openFieldPicker(): Promise<HTMLElement> {
  fireEvent.click(screen.getByRole("button", { name: "Add page filter" }));
  return await screen.findByRole("option", { name: /^county/ });
}

it("adds one filter however often its field is chosen", async () => {
  const answer = _holdTheCount();
  _render();
  const county = await _openFieldPicker();
  fireEvent.click(county);
  fireEvent.click(county);
  await answer();
  expect(onAdd).toHaveBeenCalledOnce();
});

it("adds no filter once the field list is closed", async () => {
  const answer = _holdTheCount();
  _render();
  const county = await _openFieldPicker();
  fireEvent.click(county);
  fireEvent.keyDown(county, { key: "Escape" });
  await answer();
  expect(onAdd).not.toHaveBeenCalled();
});

it("opens the chip of a new filter, even past the lines shown", async () => {
  _renderStateful({ initialFilters: NINE_FILTERS, maxLines: 2 });
  fireEvent.click(await _openFieldPicker());
  expect(
    await screen.findByRole("dialog", { name: "county" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "county, All" }),
  ).toBeInTheDocument();
});

it("searches by text a field with more than 500 values", async () => {
  vi.mocked(data.getFieldValues).mockImplementation(async ({ limit }) => {
    return { values: COUNTIES.slice(0, 3), hasMore: limit === 500 };
  });
  _render();
  fireEvent.click(await _openFieldPicker());
  await waitFor(() => {
    return expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({ mode: "contains" }),
    );
  });
});

it("chooses a field with Space", async () => {
  _render();
  await _openFieldPicker();
  const list = document.querySelector('[tabindex="0"][aria-label="Fields"]')!;
  fireEvent.keyDown(list, { key: "ArrowDown", code: "ArrowDown" });
  fireEvent.keyDown(list, { key: " " });
  await waitFor(() => {
    return expect(onAdd).toHaveBeenCalledOnce();
  });
});

it("says when no field matches the search", async () => {
  const many = Array.from({ length: 9 }, (_, index) => {
    return {
      name: `field${index}`,
      dataType: "varchar",
      detectedDataType: "VARCHAR",
    };
  });
  datasetColumns.current = many;
  _render();
  fireEvent.click(screen.getByRole("button", { name: "Add page filter" }));
  fireEvent.change(
    await screen.findByRole("combobox", { name: "Search fields" }),
    { target: { value: "zzz" } },
  );
  expect(screen.getByText("No fields found.")).toBeInTheDocument();
});

it("searches once typing stops, and keeps the list meanwhile", async () => {
  _render();
  await _openChip();
  await screen.findByRole("option", { name: "Alpine" });
  const search = screen.getByRole("combobox", { name: "Search County" });
  fireEvent.change(search, { target: { value: "K" } });
  fireEvent.change(search, { target: { value: "Ke" } });
  expect(screen.getByRole("option", { name: "Alpine" })).toBeInTheDocument();
  await waitFor(() => {
    return expect(data.getFieldValues).toHaveBeenCalledWith(
      expect.objectContaining({ search: "Ke" }),
    );
  });
  expect(data.getFieldValues).not.toHaveBeenCalledWith(
    expect.objectContaining({ search: "K" }),
  );
});

it("applies a date once its year is typed", async () => {
  _render({ filters: [{ ...COUNTY, mode: "date_range" }] });
  await _openChip();
  const from = screen.getByLabelText("From");
  fireEvent.change(from, { target: { value: "0002-11-01" } });
  fireEvent.blur(from);
  fireEvent.change(from, { target: { value: "0020-11-01" } });
  fireEvent.change(from, { target: { value: "0202-11-01" } });
  fireEvent.change(from, { target: { value: "2020-11-01" } });
  expect(onChoose).not.toHaveBeenCalled();
  fireEvent.blur(from);
  expect(onChoose).toHaveBeenCalledOnce();
  expect(onChoose).toHaveBeenCalledWith("f1", { from: "2020-11-01" });
});

it.each([
  ["contains", "Contains", "fever"],
  ["date_range", "From", "2020-11-01"],
] as const)(
  "drops what was being typed when %s is cleared",
  async (mode, inputLabel, typed) => {
    const filter =
      mode === "contains"
        ? { ...COUNTY, mode, default: "" }
        : { ...COUNTY, mode };
    const test =
      mode === "contains" ? { contains: "cough" } : { from: "2019-01-01" };
    const view = _render({ filters: [filter], choices: { f1: test } });
    fireEvent.click(screen.getByRole("button", { name: /^County, / }));
    const input = await screen.findByLabelText(inputLabel);
    fireEvent.change(input, { target: { value: typed } });
    view.rerender(<FilterBar {...props} filters={[filter]} choices={{}} />);
    expect(input).toHaveValue("");
    await _sleep(1200);
    expect(onChoose).not.toHaveBeenCalled();
  },
);

it("shows a name changed from outside", async () => {
  const view = _render();
  await _openChip();
  fireEvent.click(screen.getByRole("button", { name: "Filter settings" }));
  view.rerender(
    <FilterBar {...props} filters={[{ ...COUNTY, label: "Region" }]} />,
  );
  expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("Region");
});

it("speaks the state as it is after an undo", async () => {
  _renderStateful();
  await _openChip();
  fireEvent.click(await screen.findByRole("option", { name: "Kern" }));
  expect(screen.getByRole("status")).toHaveTextContent("County is Kern.");
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(screen.getByRole("status")).toHaveTextContent("County is All.");
});

it("says nothing about a filter that was removed", async () => {
  _renderStateful();
  await _openChip();
  fireEvent.click(await screen.findByRole("option", { name: "Kern" }));
  fireEvent.click(screen.getByRole("button", { name: "Filter settings" }));
  fireEvent.click(screen.getByRole("button", { name: "Remove filter" }));
  expect(screen.queryByText(/County is/)).not.toBeInTheDocument();
});

it.each([
  [
    { ...COUNTY, mode: "contains", default: "" } as const,
    "Contains",
    "fever",
    'County contains "fever".',
  ],
  [
    { ...COUNTY, mode: "date_range" } as const,
    "From",
    "2020-11-01",
    "County is from Nov 1, 2020.",
  ],
])("words what is spoken for $mode", async (filter, label, typed, spoken) => {
  _renderStateful({ initialFilters: [filter] });
  await _openChip();
  const input = screen.getByLabelText(label);
  fireEvent.change(input, { target: { value: typed } });
  fireEvent.blur(input);
  expect(screen.getByRole("status")).toHaveTextContent(spoken);
});

/** Reports a height for whatever is observed, as a browser does at once. */
function _stubResizeObserver(): void {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly notify: (entries: unknown[]) => void) {}
      observe(element: HTMLElement): void {
        if (element.querySelector(":scope > button")) {
          this.notify([]);
        }
      }
      unobserve(): void {}
      disconnect(): void {}
    },
  );
}

it.each([
  [[COUNTY], "0px"],
  [[], ""],
])("publishes its height only with chips: %#", (filters, height) => {
  _stubResizeObserver();
  const { container } = _render({ filters });
  const around = screen.getByRole("button", { name: "Add page filter" })
    .parentElement!.parentElement!;
  expect(container).toContainElement(around);
  expect(
    around.style.getPropertyValue("--data-page-filter-bar-height"),
  ).toBe(height);
});

it("does not say there are no values while a search is loading", async () => {
  vi.mocked(data.getFieldValues).mockImplementation(async ({ search }) => {
    if (search === "zza") {
      await new Promise(() => {});
    }
    return { values: search ? [] : ["Kern"], hasMore: false };
  });
  _render();
  await _openChip();
  await screen.findByRole("option", { name: "Kern" });
  const search = screen.getByRole("combobox", { name: "Search County" });
  fireEvent.change(search, { target: { value: "zz" } });
  expect(await screen.findByText("No values found.")).toBeInTheDocument();
  fireEvent.change(search, { target: { value: "zza" } });
  expect(screen.queryByText("No values found.")).not.toBeInTheDocument();
  await _sleep(400);
  expect(screen.queryByText("No values found.")).not.toBeInTheDocument();
});

it("puts a date back when it is left half typed", async () => {
  _render({
    filters: [{ ...COUNTY, mode: "date_range" }],
    choices: { f1: { from: "2019-01-01" } },
  });
  fireEvent.click(screen.getByRole("button", { name: /^County, / }));
  const from = await screen.findByLabelText("From");
  fireEvent.change(from, { target: { value: "0002-11-01" } });
  await _sleep(400);
  expect(from).toHaveValue("0002-11-01");
  fireEvent.blur(from);
  expect(from).toHaveValue("2019-01-01");
  expect(onChoose).not.toHaveBeenCalled();
});
