/** Exercises what the filter bar says aloud. */
import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@/test-utils";
import {
  COUNTY,
  onChoose,
  renderFilterBar,
  resetFilterBarFixtures,
  openChip,
} from "./FilterBar.fixtures";
import { renderStatefulBar } from "./FilterBar.statefulBar.fixtures";

vi.mock("@tanstack/react-router", async (original) => {
  const { mockActorRoute } = await import("./FilterBar.mocks.fixtures");
  return { ...(await original<object>()), getRouteApi: mockActorRoute };
});
vi.mock("@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets", () => {
  return import("./FilterBar.mocks.fixtures");
});

beforeEach(resetFilterBarFixtures);

it("says once how many blocks did not change", async () => {
  renderFilterBar({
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

it("moves focus to the first chip after clearing every filter", () => {
  renderStatefulBar({ initialChoices: { f1: { in: ["Kern"] } } });
  const clear = screen.getByRole("button", { name: "Clear filters" });
  clear.focus();
  fireEvent.click(clear);
  expect(screen.getByRole("button", { name: "County, All" })).toHaveFocus();
  expect(screen.getByRole("status")).toHaveTextContent("Filters cleared.");
});

it("speaks the state as it is after an undo", async () => {
  renderStatefulBar();
  await openChip();
  fireEvent.click(await screen.findByRole("option", { name: "Kern" }));
  expect(screen.getByRole("status")).toHaveTextContent("County is Kern.");
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(screen.getByRole("status")).toHaveTextContent("County is All.");
});

it("says nothing about a filter that was removed", async () => {
  renderStatefulBar();
  await openChip();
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
  renderStatefulBar({ initialFilters: [filter] });
  await openChip();
  const input = screen.getByLabelText(label);
  fireEvent.change(input, { target: { value: typed } });
  fireEvent.blur(input);
  expect(screen.getByRole("status")).toHaveTextContent(spoken);
});
