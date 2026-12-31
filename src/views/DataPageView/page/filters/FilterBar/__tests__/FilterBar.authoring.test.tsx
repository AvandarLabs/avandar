/** Exercises how an author adds, changes and removes filters. */
import { beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { FilterBar } from "@/views/DataPageView/page/filters/FilterBar/FilterBar";
import {
  COUNTIES,
  COUNTY,
  NINE_FILTERS,
  data,
  onAdd,
  onChange,
  onRemove,
  props,
  renderFilterBar,
  resetFilterBarFixtures,
  openChip,
  openFieldPicker,
} from "./FilterBar.fixtures";
import { DATASET_ID, datasetColumns } from "./FilterBar.mocks.fixtures";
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

it("adds a filter by choosing a field, with values from the data", async () => {
  renderFilterBar({ filters: [] });
  fireEvent.click(screen.getByRole("button", { name: "Add page filter" }));
  expect(await screen.findByText("Filter this page by")).toBeInTheDocument();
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

it("shows the start note and the settings only to the author", async () => {
  const { editing: _editing, ...readerProps } = props;
  render(<FilterBar {...readerProps} />, { wrapper: FilterBarTestWrapper });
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
  renderFilterBar();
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
  expect(screen.getByRole("button", { name: "Add page filter" })).toHaveFocus();
});

it("keeps focus in the popover as settings open and close", async () => {
  renderFilterBar();
  await openChip();
  const settings = screen.getByRole("button", { name: "Filter settings" });
  settings.focus();
  fireEvent.click(settings);
  expect(screen.getByRole("button", { name: "Back" })).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.getByRole("button", { name: "Filter settings" })).toHaveFocus();
});

it("opens the filter a field already has, and adds no other", async () => {
  // The fixture's county filter is renamed to "County" and shows everything.
  renderFilterBar();
  fireEvent.click(await openFieldPicker());
  expect(
    await screen.findByRole("dialog", { name: "County" }),
  ).toBeInTheDocument();
  expect(onAdd).not.toHaveBeenCalled();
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
      answers.forEach((answer) => {
        answer();
      });
    });
  };
}

it("adds one filter however often its field is chosen", async () => {
  const answer = _holdTheCount();
  renderFilterBar({ filters: [] });
  const county = await openFieldPicker();
  fireEvent.click(county);
  fireEvent.click(county);
  await answer();
  expect(onAdd).toHaveBeenCalledOnce();
});

it("adds no filter once the field list is closed", async () => {
  const answer = _holdTheCount();
  renderFilterBar();
  const county = await openFieldPicker();
  fireEvent.click(county);
  fireEvent.keyDown(county, { key: "Escape" });
  await answer();
  expect(onAdd).not.toHaveBeenCalled();
});

it("opens the chip of a new filter, even past the lines shown", async () => {
  // Nine filters on other fields, so that county has none yet.
  const initialFilters = NINE_FILTERS.map((filter) => {
    const target = { datasetId: DATASET_ID, columnName: filter.id };
    return { ...filter, targets: [target] };
  });
  renderStatefulBar({ initialFilters, maxLines: 2 });
  fireEvent.click(await openFieldPicker());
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
  renderFilterBar({ filters: [] });
  fireEvent.click(await openFieldPicker());
  await waitFor(() => {
    return expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({ mode: "contains" }),
    );
  });
});

it("chooses a field with Space", async () => {
  renderFilterBar({ filters: [] });
  await openFieldPicker();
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
  renderFilterBar();
  fireEvent.click(screen.getByRole("button", { name: "Add page filter" }));
  fireEvent.change(
    await screen.findByRole("combobox", { name: "Search fields" }),
    { target: { value: "zzz" } },
  );
  expect(screen.getByText("No fields found.")).toBeInTheDocument();
});

it("shows a name changed from outside", async () => {
  const view = renderFilterBar();
  await openChip();
  fireEvent.click(screen.getByRole("button", { name: "Filter settings" }));
  view.rerender(
    <FilterBar {...props} filters={[{ ...COUNTY, label: "Region" }]} />,
  );
  expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("Region");
});
