import { beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@/test-utils";
import { NumberGadgetWidget } from "./NumberGadgetWidget";
import type { NumberGadgetSettings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";

const mock = vi.hoisted(() => {
  return {
    value: null as unknown,
    paused: false,
    isLoading: false,
    isPlaceholderData: false,
  };
});
vi.mock(
  "@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult",
  () => {
    return {
      useGadgetResult: () => {
        return {
          isLoading: mock.isLoading,
          isPlaceholderData: mock.isPlaceholderData,
          load: {
            status: mock.paused ? "paused" : "ready",
            result: {
              type: "rows",
              rows: { columns: [], data: [{ value: mock.value }] },
            },
          },
        };
      },
    };
  },
);
function draw(settings: NumberGadgetSettings): void {
  render(
    <NumberGadgetWidget
      block={{ id: "b", type: "gadget", kind: "number", settings: {} }}
      settings={settings}
      data={{} as GadgetDataSource}
      filters={[]}
      mode="read"
    />,
  );
}
beforeEach(() => {
  mock.value = null;
  mock.paused = false;
  mock.isLoading = false;
  mock.isPlaceholderData = false;
});
it("shows an empty value", () => {
  mock.value = null;
  draw({ query: { sql: "select 1" } });
  expect(screen.getByText("No value")).toBeTruthy();
});
it("shows the unit after an integer", () => {
  mock.value = 1234;
  draw({ query: { sql: "select 1" }, unit: "cases" });
  expect(screen.getByText("cases").parentElement).toHaveTextContent(
    "1,234 cases",
  );
});
it("shows a currency before an integer", () => {
  mock.value = 1234;
  draw({ query: { sql: "select 1" }, unit: "$", unitPosition: "before" });
  expect(screen.getByText("$").parentElement).toHaveTextContent("$1,234");
});
it("preserves large integers", () => {
  mock.value = 9007199254740993n;
  draw({ query: { sql: "select 1" } });
  expect(screen.getByText("9007199254740993")).toBeTruthy();
});

it("keeps a retained value when loading is paused", () => {
  mock.value = 42;
  mock.paused = true;
  draw({ query: { sql: "select 1" } });
  expect(screen.getByText("42")).toBeTruthy();
  mock.paused = false;
});

it.each([false, true])(
  "shows an absent current value during refetch when paused is %s",
  (paused) => {
    mock.paused = paused;
    mock.isLoading = true;
    draw({ query: { sql: "select 1" }, valueColumn: "missing" });
    expect(screen.getByText("No value")).toBeTruthy();
  },
);
