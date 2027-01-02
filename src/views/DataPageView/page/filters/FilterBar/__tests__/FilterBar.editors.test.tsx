/** Exercises choosing from a filter's popover. */
import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import { FilterBar } from "@/views/DataPageView/page/filters/FilterBar/FilterBar";
import {
  COUNTY,
  data,
  onChoose,
  props,
  renderFilterBar,
  resetFilterBarFixtures,
  openChip,
  sleep,
} from "./FilterBar.fixtures";
import { FilterBarTestWrapper } from "./FilterBarTestWrapper";

vi.mock("@tanstack/react-router", async (original) => {
  const { mockActorRoute } = await import("./FilterBar.mocks.fixtures");
  return { ...(await original<object>()), getRouteApi: mockActorRoute };
});
vi.mock("@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets", () => {
  return import("./FilterBar.mocks.fixtures");
});

beforeEach(resetFilterBarFixtures);

it.each([
  [388, "calc(356px)"],
  [599, "calc(567px)"],
  [600, "var(--filter-popover-width)"],
])("sizes a reader list for a %i px page", async (width, expected) => {
  const { container } = render(
    <article data-reader-page>
      <FilterBar {...props} />
    </article>,
    { wrapper: FilterBarTestWrapper },
  );
  const article = container.querySelector("article")!;
  vi.spyOn(article, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, width, 800),
  );
  fireEvent.click(screen.getByRole("button", { name: "County, All" }));
  const list = await screen.findByRole("dialog", { name: "County" });
  expect(list.style.width).toBe(expected);
});

it("opens with the arrow key and returns to the chip on Escape", async () => {
  renderFilterBar();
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
  renderFilterBar({ filters: [{ ...COUNTY, mode: "select_single" }] });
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
  renderFilterBar({ filters: [{ ...COUNTY, options }] });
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
  renderFilterBar();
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
  renderFilterBar({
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
  renderFilterBar({ filters: [{ ...COUNTY, mode: "date_range" }] });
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

it("moves focus to the search after trying again", async () => {
  vi.mocked(data.getFieldValues).mockRejectedValueOnce(new Error("offline"));
  renderFilterBar();
  await openChip();
  const retry = await screen.findByRole("button", { name: "Try again" });
  retry.focus();
  fireEvent.click(retry);
  expect(screen.getByRole("combobox", { name: "Search County" })).toHaveFocus();
});

it("searches once typing stops, and keeps what matches meanwhile", async () => {
  renderFilterBar();
  await openChip();
  await screen.findByRole("option", { name: "Alpine" });
  const search = screen.getByRole("combobox", { name: "Search County" });
  fireEvent.change(search, { target: { value: "K" } });
  fireEvent.change(search, { target: { value: "Ke" } });
  expect(screen.getByRole("option", { name: "Kern" })).toBeInTheDocument();
  expect(
    screen.queryByRole("option", { name: "Alpine" }),
  ).not.toBeInTheDocument();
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
  renderFilterBar({ filters: [{ ...COUNTY, mode: "date_range" }] });
  await openChip();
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
    const view = renderFilterBar({ filters: [filter], choices: { f1: test } });
    fireEvent.click(screen.getByRole("button", { name: /^County, / }));
    const input = await screen.findByLabelText(inputLabel);
    fireEvent.change(input, { target: { value: typed } });
    view.rerender(<FilterBar {...props} filters={[filter]} choices={{}} />);
    expect(input).toHaveValue("");
    await sleep(1200);
    expect(onChoose).not.toHaveBeenCalled();
  },
);

it("does not say there are no values while a search is loading", async () => {
  vi.mocked(data.getFieldValues).mockImplementation(async ({ search }) => {
    if (search === "zza") {
      await new Promise(() => {});
    }
    return { values: search ? [] : ["Kern"], hasMore: false };
  });
  renderFilterBar();
  await openChip();
  await screen.findByRole("option", { name: "Kern" });
  const search = screen.getByRole("combobox", { name: "Search County" });
  fireEvent.change(search, { target: { value: "zz" } });
  expect(await screen.findByText("No values found.")).toBeInTheDocument();
  fireEvent.change(search, { target: { value: "zza" } });
  expect(screen.queryByText("No values found.")).not.toBeInTheDocument();
  await sleep(400);
  expect(screen.queryByText("No values found.")).not.toBeInTheDocument();
});

it("puts a date back when it is left half typed", async () => {
  renderFilterBar({
    filters: [{ ...COUNTY, mode: "date_range" }],
    choices: { f1: { from: "2019-01-01" } },
  });
  fireEvent.click(screen.getByRole("button", { name: /^County, / }));
  const from = await screen.findByLabelText("From");
  fireEvent.change(from, { target: { value: "0002-11-01" } });
  await sleep(400);
  expect(from).toHaveValue("0002-11-01");
  fireEvent.blur(from);
  expect(from).toHaveValue("2019-01-01");
  expect(onChoose).not.toHaveBeenCalled();
});

it("gives each popover its own width and name", async () => {
  renderFilterBar();
  await openChip();
  const dialog = screen.getByRole("dialog", { name: "County" });
  expect(dialog.style.width).toBe("var(--filter-popover-width)");
  fireEvent.click(screen.getByRole("button", { name: "Add page filter" }));
  expect(
    await screen.findByRole("dialog", { name: "Filter this page by" }),
  ).toBeInTheDocument();
});
