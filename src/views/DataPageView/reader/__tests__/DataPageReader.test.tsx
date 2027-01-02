import { noop } from "@avandar/utils";
import { expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { act, fireEvent, screen, waitFor, within } from "@/test-utils";
import {
  CHART,
  COUNTY,
  COUNTY_DATASET,
  ControlledReader,
  NINE_FILTERS,
  OTHER_CHART,
  OWN_COUNTY,
  pageWidth,
  renderFilterReader,
  renderReader,
} from "./dataPageReader.testFixtures";
import { makeParagraph } from "./makeReaderBlocks.testUtils";

it("starts at the author's choice and resets there after clearing it", () => {
  renderFilterReader({
    document: {
      ...DataPageDocument.makeEmpty(),
      filters: [COUNTY],
      blocks: [CHART],
    },
  });

  expect(screen.getByRole("button", { name: "County, Kern" })).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Reset" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Clear County" }));
  expect(screen.getByRole("button", { name: "County, All" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(screen.getByRole("button", { name: "County, Kern" })).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Reset" }),
  ).not.toBeInTheDocument();
});

it("reloads only the chart whose own filter changed", async () => {
  const { data } = renderFilterReader({
    document: {
      ...DataPageDocument.makeEmpty(),
      blocks: [{ ...CHART, ownFilters: [OWN_COUNTY] }, OTHER_CHART],
    },
  });
  const load = vi.mocked(data.load);
  await waitFor(() => {
    expect(load).toHaveBeenCalledWith(
      expect.objectContaining({
        sources: expect.objectContaining({ datasetIds: [COUNTY_DATASET] }),
      }),
      [expect.objectContaining({ test: { in: ["Kern"] } })],
    );
  });
  load.mockClear();

  fireEvent.click(screen.getByRole("button", { name: "County, Kern" }));
  fireEvent.click(await screen.findByRole("option", { name: "Alpine" }));

  await waitFor(() => {
    expect(
      load.mock.calls.map(([request]) => {
        return request.sources.datasetIds;
      }),
    ).toEqual([[COUNTY_DATASET]]);
  });
  expect(load.mock.calls[0]?.[1]).toEqual([
    expect.objectContaining({ test: { in: ["Alpine"] } }),
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(screen.getByRole("button", { name: "County, Kern" })).toBeVisible();
});

it("has no filter bar on a page without filters", () => {
  renderFilterReader({
    document: { ...DataPageDocument.makeEmpty(), blocks: [CHART] },
  });
  expect(
    screen.queryByRole("group", { name: "Page filters" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Reset" }),
  ).not.toBeInTheDocument();
});

it("opens a linked chart after the filter bar has its measured height", ({
  onTestFinished,
}) => {
  vi.useFakeTimers();
  vi.stubGlobal("CSS", {
    escape: (id: string) => {
      return id;
    },
  });
  let publishHeight = noop;
  vi.stubGlobal("ResizeObserver", function ResizeObserver(notify: () => void) {
    return {
      observe: (element: HTMLElement) => {
        if (element.hasAttribute("data-page-filter-bar")) {
          publishHeight = notify;
        }
      },
      disconnect: noop,
    };
  });
  const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get");
  height.mockImplementation(function getHeight(this: HTMLElement) {
    return this.hasAttribute("data-limited") ? 97 : 53;
  });
  const scroll = vi.spyOn(HTMLElement.prototype, "scrollIntoView");
  onTestFinished(() => {
    pageWidth.current = 0;
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const document = {
    ...DataPageDocument.makeEmpty(),
    filters: NINE_FILTERS,
    blocks: [CHART],
  };
  const { rerender, data } = renderFilterReader({
    document,
    tileId: CHART.id,
  });
  const chart = screen
    .getByRole("region", { name: "Cases by county" })
    .closest("[data-tile-id]");
  expect(chart).not.toBeNull();
  act(() => {
    vi.advanceTimersByTime(50);
  });
  expect(scroll).not.toHaveBeenCalled();
  expect(chart).not.toHaveFocus();

  pageWidth.current = 375;
  rerender(
    <ControlledReader document={document} data={data} tileId={CHART.id} />,
  );
  act(() => {
    vi.advanceTimersByTime(50);
  });
  expect(scroll).not.toHaveBeenCalled();
  expect(chart).not.toHaveFocus();

  act(() => {
    publishHeight();
    vi.advanceTimersByTime(50);
  });
  expect(scroll).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ block: "start" }),
  );
  expect(chart).toHaveFocus();
});

it("shows four filter slots on a narrow page and every filter on a wide page", ({
  onTestFinished,
}) => {
  onTestFinished(() => {
    pageWidth.current = 0;
  });
  pageWidth.current = 375;
  const page = {
    ...DataPageDocument.makeEmpty(),
    filters: NINE_FILTERS,
  };
  const { rerender, data } = renderFilterReader({ document: page });
  const bar = screen.getByRole("group", { name: "Page filters" });
  expect(within(bar).getByRole("button", { name: "7 more" })).toBeVisible();
  expect(
    within(bar).getAllByRole("button", { name: /^Filter \d, Kern$/ }),
  ).toHaveLength(2);

  pageWidth.current = 900;
  rerender(<ControlledReader document={page} data={data} />);
  expect(
    within(bar).queryByRole("button", { name: /^\d more$/ }),
  ).not.toBeInTheDocument();
  expect(
    within(bar).getAllByRole("button", { name: /^Filter \d, Kern$/ }),
  ).toHaveLength(9);
});

it("shows that a chart skipped a page filter without showing author controls or reasons", async () => {
  renderFilterReader({
    document: {
      ...DataPageDocument.makeEmpty(),
      filters: [COUNTY],
      blocks: [CHART, OTHER_CHART],
    },
  });
  expect(await screen.findByText("Not filtered by County.")).toBeVisible();
  const chart = screen.getByRole("region", { name: "Other cases" });
  const line = within(chart).getByTestId("filter-line");
  expect(line).toHaveTextContent(/^Not filtered by County\.$/);
  expect(within(line).queryByRole("button")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "County, Kern" }));
  const dialog = await screen.findByRole("dialog", { name: "County" });
  expect(
    await within(dialog).findByRole("option", { name: "Alpine" }),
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

  fireEvent.click(within(dialog).getByRole("option", { name: "Alpine" }));
  const bar = screen.getByRole("group", { name: "Page filters" });
  expect(within(bar).getByRole("status")).toHaveTextContent(
    "County is Alpine. 1 block did not change.",
  );
});

it("opens the matching block inside the reader even when another page has the same id", ({
  onTestFinished,
}) => {
  vi.useFakeTimers();
  vi.stubGlobal("CSS", {
    escape: (value: string) => {
      return value;
    },
  });
  onTestFinished(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const other = document.createElement("div");
  other.setAttribute("data-tile-id", "target");
  document.body.appendChild(other);
  onTestFinished(() => {
    return other.remove();
  });
  const otherScroll = vi.spyOn(other, "scrollIntoView");
  const { container } = renderReader({
    blocks: [makeParagraph("Target", "target")],
    props: {
      tileId: "target",
    },
  });
  const target = container.querySelector<HTMLElement>(
    '[data-tile-id="target"]',
  )!;
  const targetScroll = vi.spyOn(target, "scrollIntoView");
  act(() => {
    return vi.advanceTimersByTime(50);
  });
  expect(targetScroll).toHaveBeenCalledWith(
    expect.objectContaining({ block: "start" }),
  );
  expect(document.activeElement).toBe(target);
  expect(otherScroll).not.toHaveBeenCalled();
});

it("does not scroll to a block left out of the reader even if another page has its id", ({
  onTestFinished,
}) => {
  vi.useFakeTimers();
  vi.stubGlobal("CSS", {
    escape: (value: string) => {
      return value;
    },
  });
  onTestFinished(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const other = document.createElement("div");
  other.setAttribute("data-tile-id", "missing");
  document.body.appendChild(other);
  onTestFinished(() => {
    return other.remove();
  });
  const scroll = vi.spyOn(other, "scrollIntoView");
  renderReader({
    blocks: [
      { type: "paragraph", id: "missing", content: [], hint: "Write here" },
    ],
    props: { tileId: "missing" },
  });
  act(() => {
    return vi.advanceTimersByTime(2100);
  });
  expect(
    screen.getByRole("article", { name: "Weekly update" }),
  ).toBeInTheDocument();
  expect(scroll).not.toHaveBeenCalled();
  expect(document.activeElement).not.toBe(other);
});

await vi.hoisted(async () => {
  await import("./dataPageReader.testFixtures");
});
