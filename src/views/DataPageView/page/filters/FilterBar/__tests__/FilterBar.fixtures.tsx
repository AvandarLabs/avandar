/** The filters, data and rendering that the filter bar's tests share. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi } from "vitest";
import { act, fireEvent, render, screen } from "@/test-utils";
import { makeStubDataSource } from "@/views/DataPageView/gadgets/data/makeStubDataSource.testUtils";
import { FilterBar } from "@/views/DataPageView/page/filters/FilterBar/FilterBar";
import { DATASET_ID, datasetColumns } from "./FilterBar.mocks.fixtures";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ComponentProps, ReactNode } from "react";

/** The values the tests' county field holds. */
export const COUNTIES = [
  "Alpine",
  "Kern",
  ...Array.from({ length: 56 }, (_, index) => {
    return `County ${index + 1}`;
  }),
];

/** A filter by county that takes several values. */
export const COUNTY: DataPageDocument.Filter = {
  id: "f1",
  label: "County",
  targets: [{ datasetId: DATASET_ID, columnName: "county" }],
  mode: "select_multi",
  options: [],
  defaults: [],
};

/** More filters than two lines of chips hold. */
export const NINE_FILTERS: DataPageDocument.Filter[] = Array.from(
  { length: 9 },
  (_, index) => {
    return {
      ...COUNTY,
      id: `f${index + 1}`,
      label: `Filter ${index + 1}`,
    };
  },
);

/** The data source the bar reads fields and their values from. */
export const data = makeStubDataSource({
  load: async () => {
    return { status: "empty" };
  },
});

/** Told when a filter is added. */
export const onAdd = vi.fn();

/** Told when a filter is changed. */
export const onChange = vi.fn();

/** Told when a filter is removed. */
export const onRemove = vi.fn();

/** Told when a choice is made. */
export const onChoose = vi.fn();

/** What an author's bar with one filter is given. */
export const props: ComponentProps<typeof FilterBar> = {
  filters: [COUNTY],
  choices: {},
  data,
  onChoose,
  editing: {
    onAdd,
    onChange,
    onRemove,
    getSources: () => {
      return { datasetIds: [DATASET_ID], caseTypeIds: [], mapIds: [] };
    },
  },
  countUnfollowed: () => {
    return 0;
  },
};

/** Forgets earlier calls, and brings back the usual columns and values. */
export function resetFilterBarFixtures(): void {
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
}

/** Gives a rendered bar its own query cache. */
export function FilterBarTestWrapper({
  children,
}: {
  children: ReactNode;
}): ReactNode {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/** Renders an author's bar, with some of what it is given replaced. */
export function renderFilterBar(
  overrides: Partial<ComponentProps<typeof FilterBar>> = {},
) {
  return render(<FilterBar {...props} {...overrides} />, {
    wrapper: FilterBarTestWrapper,
  });
}

/** Opens a chip's popover and waits for it. */
export async function openChip(name = "County, All"): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name }));
  await screen.findByRole("dialog");
}

/** Opens the list of fields to add a filter for. */
export async function openFieldPicker(): Promise<HTMLElement> {
  fireEvent.click(screen.getByRole("button", { name: "Add page filter" }));
  return await screen.findByRole("option", { name: /^county/ });
}

/** Lets some time pass, for example past a pause in typing. */
export async function sleep(ms: number): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  });
}
