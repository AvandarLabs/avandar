/** Exercises how the filter bar shows choices to authors and readers. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@/test-utils";
import { FilterBar } from "@/views/DataPageView/page/filters/FilterBar/FilterBar";
import {
  COUNTY,
  NINE_FILTERS,
  onChoose,
  props,
  renderFilterBar,
  resetFilterBarFixtures,
} from "./FilterBar.fixtures";
import { renderStatefulBar } from "./FilterBar.statefulBar.fixtures";
import { FilterBarTestWrapper } from "./FilterBarTestWrapper";

vi.mock("@tanstack/react-router", async (original) => {
  const { mockActorRoute } = await import("./FilterBar.mocks.fixtures");
  return { ...(await original<object>()), getRouteApi: mockActorRoute };
});
vi.mock("@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets", () => {
  return import("./FilterBar.mocks.fixtures");
});

beforeEach(resetFilterBarFixtures);

afterEach(() => {
  vi.unstubAllGlobals();
});

it("names the choice on the chip, never All while something is chosen", () => {
  const { rerender } = renderFilterBar();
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
  renderFilterBar({ choices: { f1: test } });
  expect(screen.getByRole("button", { name: `County, ${text}` })).toBeVisible();
});

it("clears one filter from its chip", async () => {
  renderFilterBar({ choices: { f1: { in: ["Kern"] } } });
  fireEvent.click(screen.getByRole("button", { name: "Clear County" }));
  expect(onChoose).toHaveBeenCalledWith("f1", undefined);
});

it.each([
  ["clear", "Clear filters"],
  ["reset", "Reset"],
] as const)("goes back with %s", async (label, name) => {
  const onReset = vi.fn();
  const { rerender } = renderFilterBar();
  expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  rerender(<FilterBar {...props} reset={{ label, onReset }} />);
  fireEvent.click(screen.getByRole("button", { name }));
  expect(onReset).toHaveBeenCalledOnce();
});

it("keeps filters in use on screen when the bar may show only two lines", async () => {
  renderFilterBar({
    filters: NINE_FILTERS,
    choices: { f9: { in: ["Kern"] } },
    maxLines: 2,
  });
  const chips = screen.getAllByRole("button", { name: /^Filter \d, / });
  expect(chips[0]).toHaveAccessibleName("Filter 9, Kern");
  expect(chips).toHaveLength(3);
  fireEvent.click(screen.getByRole("button", { name: /^\d more$/ }));
  expect(screen.getAllByRole("button", { name: /^Filter \d, / })).toHaveLength(
    9,
  );
});

it("folds expanded filters after a press outside the bar", () => {
  renderStatefulBar({ initialFilters: NINE_FILTERS, maxLines: 2 });
  fireEvent.click(screen.getByRole("button", { name: "6 more" }));
  expect(screen.getAllByRole("button", { name: /^Filter \d, / })).toHaveLength(
    9,
  );
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(screen.getAllByRole("button", { name: /^Filter \d, / })).toHaveLength(
    3,
  );
});

it("shows a hidden choice first after a press outside without focus moving", async () => {
  renderStatefulBar({
    initialFilters: NINE_FILTERS,
    maxLines: 2,
    reserveReset: true,
  });
  fireEvent.click(screen.getByRole("button", { name: "7 more" }));
  fireEvent.click(screen.getByRole("button", { name: "Filter 7, All" }));
  const list = await screen.findByRole("dialog", { name: "Filter 7" });
  const search = within(list).getByRole("combobox", {
    name: "Search Filter 7",
  });
  act(() => {
    search.focus();
  });
  fireEvent.click(await within(list).findByRole("option", { name: "Kern" }));
  expect(search).toHaveFocus();
  fireEvent.pointerDown(document.body);
  fireEvent.click(document.body);
  expect(
    screen.getAllByRole("button", { name: /^Filter \d, / })[0],
  ).toHaveAccessibleName("Filter 7, Kern");
});

it("folds expanded filters when keyboard focus leaves the bar", () => {
  renderStatefulBar({ initialFilters: NINE_FILTERS, maxLines: 2 });
  fireEvent.click(screen.getByRole("button", { name: "6 more" }));
  act(() => {
    screen.getByRole("button", { name: "Undo" }).focus();
  });
  expect(screen.getAllByRole("button", { name: /^Filter \d, / })).toHaveLength(
    3,
  );
});

it.each([false, true])(
  "folds expanded filters when Tab leaves the document: shift=%s",
  (shiftKey) => {
    renderStatefulBar({ initialFilters: NINE_FILTERS, maxLines: 2 });
    fireEvent.click(screen.getByRole("button", { name: "6 more" }));
    fireEvent.keyDown(document, { key: "Tab", shiftKey });
    fireEvent.blur(window);
    expect(
      screen.getAllByRole("button", { name: /^Filter \d, / }),
    ).toHaveLength(3);
  },
);

it("keeps expanded filters open on a pointer window blur", () => {
  renderStatefulBar({ initialFilters: NINE_FILTERS, maxLines: 2 });
  fireEvent.click(screen.getByRole("button", { name: "6 more" }));
  fireEvent.pointerDown(document.body);
  fireEvent.blur(window);
  expect(screen.getAllByRole("button", { name: /^Filter \d, / })).toHaveLength(
    9,
  );
});

it("keeps expanded filters open on an unrelated window blur", () => {
  renderStatefulBar({ initialFilters: NINE_FILTERS, maxLines: 2 });
  fireEvent.click(screen.getByRole("button", { name: "6 more" }));
  fireEvent.blur(window);
  expect(screen.getAllByRole("button", { name: /^Filter \d, / })).toHaveLength(
    9,
  );
});

it("keeps the cleared late filter in place while focus is in the bar", () => {
  renderStatefulBar({
    initialFilters: NINE_FILTERS,
    initialChoices: {
      f1: { in: ["Kern"] },
      f8: { in: ["Kern"] },
      f9: { in: ["Kern"] },
    },
    maxLines: 2,
  });
  const before = screen
    .getAllByRole("button", { name: /^Filter \d, / })
    .map((chip) => {
      return chip.getAttribute("data-filter-chip");
    });
  act(() => {
    screen.getByRole("button", { name: "Filter 8, Kern" }).focus();
  });
  fireEvent.click(screen.getByRole("button", { name: "Clear Filter 8" }));
  expect(screen.getByRole("button", { name: "Filter 8, All" })).toHaveFocus();
  expect(
    screen.getAllByRole("button", { name: /^Filter \d, / }).map((chip) => {
      return chip.getAttribute("data-filter-chip");
    }),
  ).toEqual(before);
});

it("only says what is chosen on a page that cannot be edited", async () => {
  const { editing: _editing, onChoose: _onChoose, ...readOnlyProps } = props;
  render(<FilterBar {...readOnlyProps} choices={{ f1: { in: ["Kern"] } }} />, {
    wrapper: FilterBarTestWrapper,
  });
  const bar = screen.getByRole("group", { name: "Page filters" });
  expect(bar).toHaveTextContent("County, Kern");
  fireEvent.click(within(bar).getByText("Kern"));
  expect(screen.queryByRole("option")).not.toBeInTheDocument();
  expect(within(bar).queryByRole("button")).not.toBeInTheDocument();
});

it("takes no space with no filters and nothing with data", () => {
  const { container } = renderFilterBar({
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

it("moves focus to the first chip that was hidden", () => {
  renderFilterBar({ filters: NINE_FILTERS, maxLines: 2 });
  const more = screen.getByRole("button", { name: "6 more" });
  act(() => {
    more.focus();
  });
  fireEvent.click(more);
  expect(screen.getByRole("button", { name: "Filter 4, All" })).toHaveFocus();
});

/** Stands in for a browser's observer, which reports a height at once. */
function _makeFakeResizeObserver(notify: (entries: unknown[]) => void) {
  return {
    observe: (element: HTMLElement): void => {
      if (element.querySelector(":scope > button")) {
        notify([]);
      }
    },
    unobserve: (): void => {},
    disconnect: (): void => {},
  };
}

/** Reports a height for whatever is observed, as a browser does at once. */
function _stubResizeObserver(): void {
  vi.stubGlobal("ResizeObserver", _makeFakeResizeObserver);
}

it.each([
  [[COUNTY], "0px"],
  [[], ""],
])("publishes its height only with chips: %#", (filters, height) => {
  _stubResizeObserver();
  const { container } = renderFilterBar({ filters });
  const around = screen.getByRole("button", { name: "Add page filter" })
    .parentElement!.parentElement!;
  expect(container).toContainElement(around);
  expect(around.style.getPropertyValue("--data-page-filter-bar-height")).toBe(
    height,
  );
});

it("publishes the sticky height before the first resize notification", () => {
  vi.stubGlobal("ResizeObserver", function makeResizeObserver() {
    return { observe: vi.fn(), disconnect: vi.fn() };
  });
  const height = vi
    .spyOn(HTMLElement.prototype, "offsetHeight", "get")
    .mockReturnValue(48);
  try {
    renderFilterBar({ filters: [COUNTY] });
    const bar = screen.getByRole("group", { name: "Page filters" });
    expect(
      bar.parentElement!.style.getPropertyValue(
        "--data-page-filter-bar-height",
      ),
    ).toBe("48px");
  } finally {
    height.mockRestore();
  }
});
