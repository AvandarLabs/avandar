import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { FIELDS, READY } from "./pageFiltersInEditor.fixtures";

const data = vi.hoisted(() => {
  return {
    key: "page-view",
    load: vi.fn(),
    getFields: vi.fn(),
    getFieldValues: vi.fn(),
    getMapSource: vi.fn(),
  };
});

vi.mock(
  "@/views/DataPageView/gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource",
  () => {
    return {
      createLiveGadgetDataSource: () => {
        return data;
      },
    };
  },
);

vi.mock("@/views/DataPageView/gadgets/ChartGadget/ChartGadgetWidget", () => {
  return {
    ChartGadgetWidget: () => {
      return null;
    },
  };
});

beforeEach(() => {
  data.load.mockResolvedValue(READY);
  data.getFields.mockResolvedValue(FIELDS);
  data.getFieldValues.mockResolvedValue({ values: ["Kern"], hasMore: false });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Opens a view through its toolbar option. */
export function openView(name: "Edit" | "Reader" | "Phone"): void {
  fireEvent.click(screen.getByRole("radio", { name }));
}

/** Chooses Kern in the county filter. */
export async function chooseKern(): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: "County, All" }));
  fireEvent.click(await screen.findByRole("option", { name: "Kern" }));
}
