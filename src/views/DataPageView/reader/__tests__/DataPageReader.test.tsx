/** The rendered document keeps the author's block layout and reading order. */
import { noop, prop } from "@avandar/utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DATA_PAGE_CONTAINER_SURFACES } from "$/models/DataPage/DataPageDocument/DataPageDocument.constants";
import { makeFullDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeFullDataPage";
import { makeReaderDocument } from "$/models/DataPage/reader/makeReaderDocument/makeReaderDocument";
import { act, fireEvent, render, screen, waitFor, within } from "@/test-utils";
import canvasClasses from "../../blocks/CanvasBlock.module.css";
import rowClasses from "../../blocks/RowBlock.module.css";
import { makeStubDataSource } from "../../gadgets/data/makeStubDataSource.testUtils";
import { DataPageReader } from "../DataPageReader";
import { makeBox, makeHeading, makeParagraph } from "./makeReaderBlocks.testUtils";
import { useFilterChoices } from "../useFilterChoices/useFilterChoices";
import type {
  GadgetDataSource,
  GadgetLoad,
} from "../../gadgets/GadgetDataSource.types";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { ComponentProps, ReactNode } from "react";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@tanstack/react-router")>()),
    getRouteApi: () => ({
      useRouteContext: () => ({ user: undefined }),
    }),
  };
});

const pageWidth = vi.hoisted(() => ({ current: 0 }));

vi.mock("@mantine/hooks", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@mantine/hooks")>()),
    useElementSize: () => ({ ref: noop, width: pageWidth.current, height: 0 }),
  };
});

vi.mock("../../gadgets/ChartGadget/ChartGadgetWidget", () => {
  return { ChartGadgetWidget: () => null };
});

const READY_NUMBER = {
  id: "number",
  type: "gadget",
  kind: "number",
  settings: { query: { sql: "SELECT 42" } },
} satisfies DataPageDocument.GadgetBlock;
const READY = async (): Promise<GadgetLoad> => {
  return {
    status: "ready",
    result: {
      type: "rows",
      rows: {
        id: uuid<QueryResult.Id>(),
        columns: [{ name: "Count", dataType: "integer" }],
        data: [{ Count: 42 }],
        numRows: 1,
      },
    },
  };
};

const COUNTY_DATASET = "00000000-0000-4000-8000-000000000001";
const OTHER_DATASET = "00000000-0000-4000-8000-000000000002";
const COUNTY = {
  id: "county",
  label: "County",
  targets: [{ datasetId: COUNTY_DATASET, columnName: "county" }],
  mode: "select_single",
  options: [],
  defaults: ["Kern"],
} satisfies DataPageDocument.Filter;
const OWN_COUNTY = { ...COUNTY, id: "own-county" };
const CHART: DataPageDocument.GadgetBlock = {
  id: "county-chart",
  name: "Cases by county",
  type: "gadget",
  kind: "chart",
  settings: {
    query: { sql: `SELECT county FROM "${COUNTY_DATASET}"` },
    columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
  },
};
const OTHER_CHART: DataPageDocument.GadgetBlock = {
  ...CHART,
  id: "other-chart",
  name: "Other cases",
  settings: {
    ...CHART.settings,
    query: { sql: `SELECT county FROM "${OTHER_DATASET}"` },
  },
};
const NINE_FILTERS = Array.from({ length: 9 }, (_, index) => {
  return { ...COUNTY, id: `filter-${index + 1}`, label: `Filter ${index + 1}` };
});

function ControlledReader({
  document,
  data,
  tileId,
}: Readonly<{
  document: DataPageDocument.T;
  data: GadgetDataSource;
  tileId?: string;
}>): ReactNode {
  const { choices, setChoices } = useFilterChoices(document);
  return (
    <DataPageReader
      document={document}
      data={data}
      mode="read"
      choices={choices}
      onChoicesChange={setChoices}
      tileId={tileId}
    />
  );
}

/** Opens the real reader with county data and caller-owned choices. */
function _renderFilterReader(document: DataPageDocument.T, tileId?: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const data = makeStubDataSource({
    load: async () => ({
      status: "ready",
      result: {
        type: "rows",
        rows: {
          id: uuid<QueryResult.Id>(),
          columns: [{ name: "county", dataType: "varchar" }],
          data: [{ county: "Kern" }, { county: "Alpine" }],
          numRows: 2,
        },
      },
    }),
  });
  vi.mocked(data.getFields).mockResolvedValue({
    datasets: { [COUNTY_DATASET]: ["county"], [OTHER_DATASET]: ["county"] },
    caseTypes: {},
  });
  vi.mocked(data.getFieldValues).mockResolvedValue({
    values: ["Kern", "Alpine"],
    hasMore: false,
  });
  const element = <ControlledReader document={document} data={data} tileId={tileId} />;
  return {
    data,
    ...render(element, {
      wrapper: ({ children }: Readonly<{ children: ReactNode }>) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    }),
  };
}

it("starts at the author's choice and resets there after clearing it", () => {
  _renderFilterReader({
    ...DataPageDocument.makeEmpty(),
    filters: [COUNTY],
    blocks: [CHART],
  });

  expect(screen.getByRole("button", { name: "County, Kern" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Reset" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Clear County" }));
  expect(screen.getByRole("button", { name: "County, All" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(screen.getByRole("button", { name: "County, Kern" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Reset" })).not.toBeInTheDocument();
});

it("reloads only the chart whose own filter changed", async () => {
  const { data } = _renderFilterReader({
    ...DataPageDocument.makeEmpty(),
    blocks: [{ ...CHART, ownFilters: [OWN_COUNTY] }, OTHER_CHART],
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
    expect(load.mock.calls.map(([request]) => request.sources.datasetIds)).toEqual([
      [COUNTY_DATASET],
    ]);
  });
  expect(load.mock.calls[0]?.[1]).toEqual([
    expect.objectContaining({ test: { in: ["Alpine"] } }),
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(screen.getByRole("button", { name: "County, Kern" })).toBeVisible();
});

it("has no filter bar on a page without filters", () => {
  _renderFilterReader({ ...DataPageDocument.makeEmpty(), blocks: [CHART] });
  expect(screen.queryByRole("group", { name: "Page filters" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reset" })).not.toBeInTheDocument();
});

it("opens a linked chart after the filter bar has its measured height", ({ onTestFinished }) => {
  vi.useFakeTimers();
  vi.stubGlobal("CSS", { escape: (id: string) => id });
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
  const { rerender, data } = _renderFilterReader(document, CHART.id);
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
  rerender(<ControlledReader document={document} data={data} tileId={CHART.id} />);
  act(() => {
    vi.advanceTimersByTime(50);
  });
  expect(scroll).not.toHaveBeenCalled();
  expect(chart).not.toHaveFocus();

  act(() => {
    publishHeight();
    vi.advanceTimersByTime(50);
  });
  expect(scroll).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ block: "start" }));
  expect(chart).toHaveFocus();
});

it("shows four filter slots on a narrow page and every filter on a wide page", ({ onTestFinished }) => {
  onTestFinished(() => {
    pageWidth.current = 0;
  });
  pageWidth.current = 375;
  const page = {
    ...DataPageDocument.makeEmpty(),
    filters: NINE_FILTERS,
  };
  const { rerender, data } = _renderFilterReader(page);
  const bar = screen.getByRole("group", { name: "Page filters" });
  expect(within(bar).getByRole("button", { name: "7 more" })).toBeVisible();
  expect(within(bar).getAllByRole("button", { name: /^Filter \d, Kern$/ })).toHaveLength(2);

  pageWidth.current = 900;
  rerender(<ControlledReader document={page} data={data} />);
  expect(within(bar).queryByRole("button", { name: /^\d more$/ })).not.toBeInTheDocument();
  expect(within(bar).getAllByRole("button", { name: /^Filter \d, Kern$/ })).toHaveLength(9);
});

it("shows that a chart skipped a page filter without showing author controls or reasons", async () => {
  _renderFilterReader({
    ...DataPageDocument.makeEmpty(),
    filters: [COUNTY],
    blocks: [CHART, OTHER_CHART],
  });
  expect(await screen.findByText("Not filtered by County.")).toBeVisible();
  const chart = screen.getByRole("region", { name: "Other cases" });
  const line = within(chart).getByTestId("filter-line");
  expect(line).toHaveTextContent(/^Not filtered by County\.$/);
  expect(within(line).queryByRole("button")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "County, Kern" }));
  const dialog = await screen.findByRole("dialog", { name: "County" });
  expect(await within(dialog).findByRole("option", { name: "Alpine" })).toBeInTheDocument();
  expect(screen.queryByText("Readers start with what you choose here.")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Filter settings" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Add page filter" })).not.toBeInTheDocument();

  fireEvent.click(within(dialog).getByRole("option", { name: "Alpine" }));
  const bar = screen.getByRole("group", { name: "Page filters" });
  expect(within(bar).getByRole("status")).toHaveTextContent(
    "County is Alpine. 1 block did not change.",
  );
});

function _renderReader(
  blocks: DataPageDocument.Block[],
  props: Partial<ComponentProps<typeof DataPageReader>> = {},
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <DataPageReader
      document={{
        ...DataPageDocument.makeEmpty(),
        header: { title: "Weekly update" },
        blocks,
      }}
      data={makeStubDataSource({ load: READY })}
      mode="read"
      choices={{}}
      onChoicesChange={noop}
      {...props}
    />,
    {
      wrapper: ({ children }: Readonly<{ children: ReactNode }>) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
}

it("opens the matching block inside the reader even when another page has the same id", ({ onTestFinished }) => {
  vi.useFakeTimers();
  vi.stubGlobal("CSS", { escape: (value: string) => value });
  onTestFinished(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const other = document.createElement("div");
  other.setAttribute("data-tile-id", "target");
  document.body.appendChild(other);
  onTestFinished(() => other.remove());
  const otherScroll = vi.spyOn(other, "scrollIntoView");
  const { container } = _renderReader([makeParagraph("Target", "target")], { tileId: "target" });
  const target = container.querySelector<HTMLElement>('[data-tile-id="target"]')!;
  const targetScroll = vi.spyOn(target, "scrollIntoView");
  act(() => vi.advanceTimersByTime(50));
  expect(targetScroll).toHaveBeenCalledWith(expect.objectContaining({ block: "start" }));
  expect(document.activeElement).toBe(target);
  expect(otherScroll).not.toHaveBeenCalled();
});

it("does not scroll to a block left out of the reader even if another page has its id", ({ onTestFinished }) => {
  vi.useFakeTimers();
  vi.stubGlobal("CSS", { escape: (value: string) => value });
  onTestFinished(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const other = document.createElement("div");
  other.setAttribute("data-tile-id", "missing");
  document.body.appendChild(other);
  onTestFinished(() => other.remove());
  const scroll = vi.spyOn(other, "scrollIntoView");
  _renderReader([{ type: "paragraph", id: "missing", content: [], hint: "Write here" }], { tileId: "missing" });
  act(() => vi.advanceTimersByTime(2100));
  expect(screen.getByRole("article", { name: "Weekly update" })).toBeInTheDocument();
  expect(scroll).not.toHaveBeenCalled();
  expect(document.activeElement).not.toBe(other);
});

it("draws every readable block once with its id", () => {
  const page = makeFullDataPage({ gadget: READY_NUMBER });
  const { container } = _renderReader([], { document: page });
  const expected = DataPageDocument.getBlocks(makeReaderDocument(page))
    .filter((block) => {
      return block.type !== "unknown";
    })
    .map(prop("id"));
  const drawn = [...container.querySelectorAll("[data-tile-id]")].map(
    (element) => {
      return element.getAttribute("data-tile-id");
    },
  );
  expect(drawn).toEqual(expect.arrayContaining(expected));
  expect(new Set(drawn).size).toBe(drawn.length);
});

it("starts block headings under the page title", () => {
  _renderReader([
    makeHeading({ level: 1, text: "Findings" }),
    makeHeading({ level: 2, text: "North", id: "north" }),
    makeHeading({ level: 3, text: "Visits", id: "visits" }),
    makeHeading({ level: 4, text: "Last week", id: "week" }),
  ]);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Weekly update");
  const names = ["Findings", "North", "Visits", "Last week"];
  names.forEach((name, index) => {
    expect(screen.getByRole("heading", { level: index + 2, name }))
      .toHaveAttribute("data-heading", String(index + 1));
  });
});

it("keeps the space and tag of an empty heading out of the accessibility tree", () => {
  const { container } = _renderReader([makeHeading({ level: 2, text: "" })]);
  expect(container.querySelector('h3[data-tile-id="heading"]')).toHaveAttribute("aria-hidden", "true");
  expect(screen.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();
});

it("names the article with its title when the title is visually hidden", () => {
  _renderReader([], {
    document: {
      ...DataPageDocument.makeEmpty(),
      header: { title: "Hidden title", hideTitle: true },
    },
  });
  const article = screen.getByRole("article", { name: "Hidden title" });
  expect(article).toContainElement(screen.getByRole("heading", { level: 1, name: "Hidden title" }));
});

it("supplies the title of an untitled page", () => {
  _renderReader([], { document: DataPageDocument.makeEmpty() });
  expect(screen.getByRole("heading", { level: 1, name: "Untitled page" })).toBeVisible();
});

it("applies wide mode only to blocks directly on the page", () => {
  const { container } = _renderReader([
    { ...READY_NUMBER, id: "wide", wide: true },
    { ...READY_NUMBER, id: "plain" },
    {
      type: "row",
      id: "row",
      columns: [
        { id: "left", width: 600, blocks: [{ ...READY_NUMBER, id: "inside", wide: true }] },
        { id: "right", width: 600, blocks: [makeParagraph("Beside it")] },
      ],
    },
  ]);
  expect(container.querySelector('[data-tile-id="wide"]')).toHaveAttribute("data-page-wide");
  expect(container.querySelector('[data-tile-id="plain"]')).not.toHaveAttribute("data-page-wide");
  expect(container.querySelector('[data-tile-id="inside"]')).not.toHaveAttribute("data-page-wide");
});

it("sets the alignment read by shared paragraph and list styles", () => {
  _renderReader([
    { ...makeParagraph("Centered paragraph"), align: "center" },
    {
      type: "list",
      id: "list",
      align: "center",
      list: { ordered: false, items: [{ content: [{ type: "text", text: "Centered entry" }] }] },
    },
    makeParagraph("Unaligned paragraph", "unaligned"),
  ]);
  expect(screen.getByText("Centered paragraph")).toHaveAttribute("data-page-align", '"center"');
  expect(screen.getByRole("list")).toHaveAttribute("data-page-align", '"center"');
  expect(screen.getByText("Unaligned paragraph")).not.toHaveAttribute("data-page-align");
  expect(screen.getByText("Centered paragraph")).not.toHaveAttribute("dir");
});

it("nests every inline mark and preserves line breaks", () => {
  const { container } = _renderReader([
    makeParagraph([
      {
        type: "text",
        text: "Marked",
        marks: [{ type: "bold" }, { type: "italic" }, { type: "underline" }, { type: "strike" }, { type: "code" }],
      },
      { type: "hardBreak" },
      { type: "text", text: "Open", marks: [{ type: "link", attrs: { href: "https://example.org" } }] },
    ]),
  ]);
  expect(container.querySelector("strong em u s code")).toHaveTextContent("Marked");
  expect(container.querySelector("br")).toBeInTheDocument();
  const link = screen.getByRole("link", { name: "Open" });
  expect(link).toHaveAttribute("href", "https://example.org");
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

it("drops an unsafe link and keeps its text", () => {
  _renderReader([makeParagraph([
    { type: "text", text: "Open", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] },
  ])]);
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  expect(screen.getByText("Open")).toBeVisible();
});

it("draws a three-level list with its numbering and paragraph entries", () => {
  const _entry = (text: string) => {
    return { content: makeParagraph(text).content };
  };
  const { container } = _renderReader([{
    type: "list",
    id: "list",
    list: {
      ordered: true,
      start: 7,
      items: [{
        ..._entry("First"),
        lists: [{
          ordered: false,
          items: [{
            ..._entry("Second"),
            lists: [{ ordered: true, start: 3, items: [_entry("Third")] }],
          }],
        }],
      }],
    },
  }]);
  expect(container.querySelector('ol[start="7"] > li > p')).toHaveTextContent("First");
  expect(container.querySelector("ol > li > ul > li > p")).toHaveTextContent("Second");
  expect(container.querySelector('ol > li > ul > li > ol[start="3"] > li > p')).toHaveTextContent("Third");
});

it("uses the shared quote, code and divider structure and explicit spacing", () => {
  const { container } = _renderReader([
    { type: "quote", id: "quote", content: makeParagraph("We agree").content, cite: "Minutes", spaceAbove: 20 },
    { type: "code", id: "code", code: "SELECT 1;\nSELECT 2;" },
    { type: "divider", id: "divider" },
  ]);
  const quote = container.querySelector<HTMLElement>("blockquote");
  expect(quote).toHaveTextContent("We agree");
  expect(quote).toHaveAttribute("data-cite", "Minutes");
  expect(quote?.style.getPropertyValue("--block-space-above")).toBe("20px");
  expect(container.querySelector("pre code")?.textContent).toBe("SELECT 1;\nSELECT 2;");
  expect(screen.getByRole("separator")).toHaveAttribute("data-tile-id", "divider");
});

it("keeps the final empty line of code visible without changing its text", () => {
  const { container } = _renderReader([
    { type: "code", id: "with-newline", code: "SELECT 1;\n" },
    { type: "code", id: "without-newline", code: "SELECT 2;" },
  ]);
  const withNewline = container.querySelector('[data-tile-id="with-newline"] code');
  const withoutNewline = container.querySelector('[data-tile-id="without-newline"] code');
  expect(withNewline?.textContent).toBe("SELECT 1;\n");
  expect(withNewline?.querySelector('br[aria-hidden="true"]')).not.toBeNull();
  expect(withoutNewline?.querySelector("br")).toBeNull();
});

it("keeps shared row and box stacks around their blocks", () => {
  const { container } = _renderReader([
    {
      type: "row",
      id: "row",
      columns: [
        { id: "left", width: 600, blocks: [READY_NUMBER] },
        { id: "right", width: 600, blocks: [makeParagraph("Beside it")] },
      ],
    },
    makeBox({ id: "box", surface: "info", title: "Note", maxWidth: "narrow", blocks: [makeParagraph("In a box", "inside")] }),
  ]);
  const stack = container.querySelector('[data-tile-id="left"]')?.firstElementChild;
  expect(stack).toHaveClass(rowClasses.rowBlockStack);
  expect(stack?.children).toHaveLength(1);
  expect(stack?.firstElementChild).toHaveAttribute("data-page-gadget", "number");
  const box = container.querySelector('[data-tile-id="box"]')!;
  expect(box).toHaveAttribute("data-surface", "info");
  expect(box).toHaveAttribute("data-max-width", "narrow");
  expect([...box.children].map(prop("textContent"))).toEqual(["Note", "In a box"]);
  expect(box.lastElementChild).toHaveClass(rowClasses.rowBlockStack);
});

it("keeps a box title outside prose paragraph direction rules", () => {
  _renderReader([
    makeBox({ id: "box-title", title: "By place", blocks: [makeParagraph("Content")] }),
  ]);
  const title = screen.getByText("By place");
  expect(title.tagName).toBe("DIV");
  expect(title.matches("p, blockquote, [data-heading]")).toBe(false);
});

it.each(DATA_PAGE_CONTAINER_SURFACES)("draws a %s box without a title", (surface) => {
  const { container } = _renderReader([makeBox({ id: "box", surface, blocks: [makeParagraph("In a box")] })]);
  const box = container.querySelector('[data-tile-id="box"]');
  expect(box).toHaveAttribute("data-surface", surface);
  expect(box?.children).toHaveLength(1);
  expect(box?.firstElementChild).toHaveTextContent("In a box");
});

it("pairs numbers across a blank-only column when the row stacks", () => {
  const { container } = _renderReader([{
    type: "row",
    id: "row",
    columns: [
      { id: "first", width: 400, blocks: [READY_NUMBER] },
      { id: "blank", width: 400, blocks: [makeParagraph("")] },
      { id: "last", width: 400, blocks: [{ ...READY_NUMBER, id: "last-number" }] },
    ],
  }]);
  const blank = container.querySelector<HTMLElement>('[data-tile-id="blank"]');
  expect(blank).toHaveAttribute("data-blank");
  expect(blank?.style.getPropertyValue("--column-width")).toBe("400");
  const first = container.querySelector('[data-tile-id="number"]');
  const last = container.querySelector('[data-tile-id="last-number"]');
  expect(first).toHaveAttribute("data-number-place", "start");
  expect(last).toHaveAttribute("data-number-place", "end");
  expect(first).toHaveAttribute("data-first-line");
  expect(last).toHaveAttribute("data-first-line");
});

it("lets text in the row interrupt a pair of numbers", () => {
  const { container } = _renderReader([{
    type: "row",
    id: "row",
    columns: [
      { id: "first", width: 600, blocks: [READY_NUMBER, makeParagraph("Interlude")] },
      { id: "last", width: 600, blocks: [{ ...READY_NUMBER, id: "last-number" }] },
    ],
  }]);
  const numbers = container.querySelectorAll('[data-page-gadget="number"]');
  expect(numbers[0]).toHaveAttribute("data-number-place", "alone");
  expect(numbers[0]).toHaveAttribute("data-first-line");
  expect(numbers[1]).toHaveAttribute("data-number-place", "alone");
  expect(numbers[1]).not.toHaveAttribute("data-first-line");
});

it("orders canvas items spatially and keeps their saved stacking order", () => {
  const { container } = _renderReader([{
    type: "canvas",
    id: "canvas",
    height: 480,
    items: [
      { id: "low", x: 0, y: 300, width: 600, height: 100, blocks: [makeParagraph("Second", "second")] },
      { id: "high", x: 600, y: 40, width: 400, height: 300, blocks: [makeParagraph("First", "first")] },
    ],
  }]);
  expect(screen.getAllByText(/First|Second/).map(prop("textContent"))).toEqual(["First", "Second"]);
  const canvas = container.querySelector<HTMLElement>('[data-tile-id="canvas"]')!;
  expect(canvas).toHaveClass(canvasClasses.canvas);
  expect(canvas.style.getPropertyValue("--block-height")).toBe("480px");
  expect(canvas.firstElementChild).toHaveClass(canvasClasses.items);
  const [high, low] = [...canvas.firstElementChild!.children] as HTMLElement[];
  expect(high).not.toHaveAttribute("data-lone-drawing");
  expect(high?.firstElementChild).toHaveClass(canvasClasses.content);
  expect(high?.style.getPropertyValue("--canvas-item-x")).toBe("600");
  expect(high?.style.getPropertyValue("--canvas-item-y")).toBe("40px");
  expect(high?.style.getPropertyValue("--canvas-item-width")).toBe("400");
  expect(high?.style.getPropertyValue("--canvas-item-height")).toBe("300px");
  expect(high?.style.zIndex).toBe("1");
  expect(low?.style.zIndex).toBe("0");
});

it("marks gadgets and pictures that fill an entire canvas item", () => {
  const { container } = _renderReader([{
    type: "canvas",
    id: "canvas",
    height: 480,
    items: [
      { id: "gadget", x: 0, y: 0, width: 600, height: 300, blocks: [READY_NUMBER] },
      {
        id: "picture",
        x: 600,
        y: 40,
        width: 400,
        height: 200,
        blocks: [{ type: "image", id: "image", picture: { fileId: "gone" }, alt: "Trees" }],
      },
    ],
  }]);
  expect(container.querySelector('[data-tile-id="gadget"]')).toHaveAttribute("data-lone-drawing");
  expect(container.querySelector('[data-tile-id="picture"]')).toHaveAttribute("data-lone-drawing");
});

it.each(["", "A clinic"])("shows accessible fallback text for an unavailable picture with description %j", async (alt) => {
  _renderReader([{ type: "image", id: "picture", picture: { fileId: "gone" }, alt }]);
  expect(await screen.findByRole("img", { name: alt || "Picture without a description" })).toBeVisible();
});

it("sets heights for gadgets with their own size and those using the usual height", async () => {
  const { container } = _renderReader([
    { ...READY_NUMBER, id: "custom", height: 275 },
    { ...READY_NUMBER, id: "usual" },
  ]);
  const custom = container.querySelector<HTMLElement>('[data-tile-id="custom"]');
  const usual = container.querySelector<HTMLElement>('[data-tile-id="usual"]');
  expect(custom?.style.getPropertyValue("--block-height")).toBe("275px");
  expect(usual?.style.getPropertyValue("--block-height")).toBe("");
  expect(usual?.style.getPropertyValue("--usual-height")).toMatch(/^\d+px$/);
  expect(await screen.findAllByText("42")).toHaveLength(2);
});
