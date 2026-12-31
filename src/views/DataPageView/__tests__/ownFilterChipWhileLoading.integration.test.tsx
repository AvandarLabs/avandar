/** A block's own chip names a choice only beside the result of that choice. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Editor } from "@tiptap/core";
import { afterEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import { WidgetHostLayer } from "@/views/DataPageView/widgets/WidgetHostLayer";
import {
  A,
  B,
  COUNTY,
  FAILED,
  FIELDS,
  makeChart,
  READY,
} from "./pageFiltersInEditor.fixtures";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";

const source = vi.hoisted(() => {
  return {
    key: "editor",
    load: vi.fn(),
    getFields: vi.fn(),
    getFieldValues: vi.fn(),
    getMapSource: vi.fn(),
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
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace" };
    },
  };
});
vi.mock(
  "@/views/DataPageView/gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource",
  () => {
    return {
      createLiveGadgetDataSource: (): GadgetDataSource => {
        return source;
      },
    };
  },
);
vi.mock("@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets", () => {
  return {
    useSetupDatasets: () => {
      return [];
    },
  };
});
vi.mock("@/views/DataPageView/gadgets/GadgetViews/GadgetViews", () => {
  return {
    GadgetViews: {
      all: [],
      get: () => {
        return {
          defaultHeight: 120,
          label: { id: "Chart" },
          drawing: {
            type: "data",
            renderWidget: ({
              filters,
            }: {
              filters: ReadonlyArray<{ test: unknown }>;
            }) => {
              return <div>Narrowed by {JSON.stringify(filters[0]?.test)}</div>;
            },
            renderSettings: () => {
              return null;
            },
          },
        };
      },
    },
  };
});

let editor: Editor;
afterEach(() => {
  editor?.destroy();
  vi.resetAllMocks();
});

const UNNARROWED = "Narrowed by";
const BY_KERN = 'Narrowed by {"in":["Kern"]}';
const BY_ALPINE = 'Narrowed by {"in":["Alpine"]}';

/** A number whose SQL can only be narrowed by the column it shows. */
const TOTALS_ONLY: DataPageDocument.GadgetBlock = {
  id: "number",
  type: "gadget",
  kind: "number",
  settings: {
    query: { sql: `SELECT sum("cases") AS "cases" FROM "${A}" GROUP BY ALL` },
    valueColumn: "cases",
  },
};

function _setup({
  block = makeChart({ id: "chartA", datasetId: A }),
  chosen = [],
  datasetId = A,
  withPlainCopy = false,
}: {
  block?: DataPageDocument.GadgetBlock;
  chosen?: string[];
  /** The data that the block's own filter targets. */
  datasetId?: string;
  /** Puts the same block, with no filter of its own, above it. */
  withPlainCopy?: boolean;
} = {}): void {
  source.getFieldValues.mockResolvedValue({
    values: ["Alpine", "Kern"],
    hasMore: false,
  });
  const own = {
    ...COUNTY,
    id: "own",
    targets: [{ datasetId, columnName: "county" }],
    defaults: chosen,
  };
  const widgetHosts = createWidgetHostRegistry();
  const element = document.body.appendChild(document.createElement("div"));
  editor = new Editor({
    element,
    extensions: createDataPageExtensions({
      widgetHosts,
      onEnterGadget: () => {
        return false;
      },
      onEnterTitle: () => {},
    }),
    content: DataPageEditorAdapter.toEditor({
      ...DataPageDocument.makeEmpty(),
      blocks: [
        ...(withPlainCopy ? [{ ...block, id: "plain" }] : []),
        { ...block, ownFilters: [own] },
      ],
    }),
  });
  _renderWidgetHosts(widgetHosts);
}

function _renderWidgetHosts(
  widgetHosts: ReturnType<typeof createWidgetHostRegistry>,
): void {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <DataPageEditorSessionContext.Provider
        value={{ editor, widgetHosts } as DataPageEditorSession}
      >
        <WidgetHostLayer />
      </DataPageEditorSessionContext.Provider>
    </QueryClientProvider>,
  );
}

/** Makes later calls wait, and returns the way to answer them. */
function _holdFrom<T>(mock: ReturnType<typeof vi.fn>): (answer: T) => void {
  const held = Promise.withResolvers<T>();
  mock.mockReturnValue(held.promise);
  return (answer) => {
    act(() => {
      held.resolve(answer);
    });
  };
}

async function _tick(chip: string, ...values: string[]): Promise<void> {
  fireEvent.click(await screen.findByRole("button", { name: chip }));
  for (const name of values) {
    fireEvent.click(await screen.findByRole("option", { name }));
  }
}

/** What the block's chip reads and is called, also behind its open list. */
function _expectChip(name: string): void {
  const chip = document.querySelector('[data-filter-chip="own"]');
  expect(chip).toHaveAttribute("aria-label", name);
  expect(chip).toHaveTextContent(name);
}

/** Waits for the page to hold the values that were ticked. */
async function _waitForChoice(...values: string[]): Promise<void> {
  await waitFor(() => {
    const [own] = editor.state.doc.lastChild!.attrs.ownFilters;
    expect(own.defaults).toEqual(values);
  });
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
  });
}

it("keeps the old choice on the chip until the new result is there", async () => {
  source.load.mockResolvedValue(READY);
  source.getFields.mockResolvedValue(FIELDS);
  _setup({ chosen: ["Kern"] });
  await screen.findByText(BY_KERN);
  const answer = _holdFrom(source.load);

  await _tick("County, Kern", "Alpine", "Kern");
  await _waitForChoice("Alpine");

  _expectChip("County, Kern");
  expect(screen.getByText(BY_KERN)).toBeInTheDocument();
  expect(screen.getByRole("option", { name: "Alpine" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  // The second choice builds on the first, not on what the chip still says.
  expect(source.load.mock.lastCall![1]).toMatchObject([
    { test: { in: ["Alpine"] } },
  ]);
  answer(READY);
  expect(await screen.findByText(BY_ALPINE)).toBeInTheDocument();
  _expectChip("County, Alpine");
});

it("keeps All on the chip while the fields and then the result load", async () => {
  source.load.mockResolvedValue(READY);
  _setup();
  await screen.findByText(UNNARROWED);
  const answerFields = _holdFrom(source.getFields);
  const answerLoad = _holdFrom(source.load);

  await _tick("County, All", "Kern");
  await _waitForChoice("Kern");
  _expectChip("County, All");

  answerFields(FIELDS);
  await waitFor(() => {
    return expect(source.load).toHaveBeenCalledTimes(2);
  });
  _expectChip("County, All");
  expect(screen.getByText(UNNARROWED)).toBeInTheDocument();

  answerLoad(READY);
  expect(await screen.findByText(BY_KERN)).toBeInTheDocument();
  _expectChip("County, Kern");
});

it("offers no clearing at once, and names All once all is shown", async () => {
  source.load.mockResolvedValue(READY);
  source.getFields.mockResolvedValue(FIELDS);
  _setup({ chosen: ["Kern"] });
  await screen.findByText(BY_KERN);
  const answer = _holdFrom(source.load);

  fireEvent.click(screen.getByRole("button", { name: "Clear County" }));
  await _waitForChoice();

  _expectChip("County, Kern");
  expect(screen.queryByRole("button", { name: "Clear County" })).toBeNull();
  answer(READY);
  expect(await screen.findByText(UNNARROWED)).toBeInTheDocument();
  _expectChip("County, All");
});

it("names All when all is shown while a newer choice is read", async () => {
  source.load.mockResolvedValue(READY);
  source.getFields.mockResolvedValue(FIELDS);
  _setup({ chosen: ["Kern"] });
  await screen.findByText(BY_KERN);
  const answerUnfiltered = _holdFrom(source.load);

  await _tick("County, Kern", "Kern");
  await _waitForChoice();
  const answerFields = _holdFrom(source.getFields);
  fireEvent.click(screen.getByRole("option", { name: "Alpine" }));
  await _waitForChoice("Alpine");
  const answerAlpine = _holdFrom(source.load);

  answerUnfiltered(READY);
  expect(await screen.findByText(UNNARROWED)).toBeInTheDocument();
  _expectChip("County, All");

  answerFields(FIELDS);
  await waitFor(() => {
    return expect(source.load).toHaveBeenCalledTimes(3);
  });
  expect(screen.getByText(UNNARROWED)).toBeInTheDocument();
  _expectChip("County, All");

  answerAlpine(READY);
  expect(await screen.findByText(BY_ALPINE)).toBeInTheDocument();
  _expectChip("County, Alpine");
  expect(source.load).toHaveBeenCalledTimes(3);
});

it.each([
  { why: "only has totals", options: { block: TOTALS_ONLY } },
  { why: "does not have linked", options: { datasetId: B } },
])(
  "names a choice that a block which $why cannot follow once that is known",
  async ({ options }) => {
    source.load.mockResolvedValue(READY);
    _setup(options);
    await screen.findByText(UNNARROWED);
    const answerFields = _holdFrom(source.getFields);

    // Until the fields are read, the number on screen is all there is to name.
    await _tick("County, All", "Kern");
    await _waitForChoice("Kern");
    _expectChip("County, All");
    expect(screen.getByTestId("filter-line")).not.toHaveTextContent(
      "Not filtered by",
    );

    answerFields(FIELDS);
    await waitFor(() => {
      expect(screen.getByTestId("filter-line")).toHaveTextContent(
        "Not filtered by County.",
      );
    });
    _expectChip("County, Kern");

    fireEvent.click(screen.getByRole("option", { name: "Alpine" }));
    await _waitForChoice("Kern", "Alpine");
    _expectChip("County, Kern, Alpine");
    expect(source.load).toHaveBeenCalledTimes(1);
  },
);

it.each(["fields", "result"] as const)(
  "names the choice beside a failure to load the %s",
  async (failing) => {
    source.load.mockResolvedValueOnce(READY).mockResolvedValue(FAILED);
    if (failing === "fields") {
      source.getFields.mockRejectedValue(new Error("offline"));
    } else {
      source.getFields.mockResolvedValue(FIELDS);
    }
    _setup();
    await screen.findByText(UNNARROWED);

    await _tick("County, All", "Kern");
    await _waitForChoice("Kern");

    expect(await screen.findByText("This couldn't load.")).toBeVisible();
    _expectChip("County, Kern");
  },
);

function _getDrawings(): HTMLElement[] {
  return screen.queryAllByText(/^Narrowed by/);
}

it("draws no unfiltered result beside a copied block's own choice", async () => {
  source.load.mockResolvedValueOnce(READY);
  const answerLoad = _holdFrom(source.load);
  const answerFields = _holdFrom(source.getFields);
  _setup({ chosen: ["Kern"], withPlainCopy: true });

  // The block without a filter draws the result that both queries share.
  await screen.findByText(UNNARROWED);
  expect(_getDrawings()).toHaveLength(1);
  _expectChip("County, Kern");

  answerFields(FIELDS);
  await waitFor(() => {
    return expect(source.load).toHaveBeenCalledTimes(2);
  });
  expect(_getDrawings()).toHaveLength(1);
  _expectChip("County, Kern");

  answerLoad(READY);
  expect(await screen.findByText(BY_KERN)).toBeInTheDocument();
  expect(screen.getByText(UNNARROWED)).toBeInTheDocument();
  _expectChip("County, Kern");
});

it("draws no unfiltered result beside the choice while trying again", async () => {
  source.load.mockResolvedValueOnce(READY);
  source.getFields.mockRejectedValueOnce(new Error("offline"));
  _setup();
  await screen.findByText(UNNARROWED);
  const answerLoad = _holdFrom(source.load);
  await _tick("County, All", "Kern");
  await screen.findByText("This couldn't load.");
  const answerFields = _holdFrom(source.getFields);

  fireEvent.click(screen.getByText("Try again"));
  await waitFor(() => {
    return expect(source.getFields).toHaveBeenCalledTimes(2);
  });
  expect(_getDrawings()).toHaveLength(0);
  _expectChip("County, Kern");

  answerFields(FIELDS);
  await waitFor(() => {
    return expect(source.load).toHaveBeenCalledTimes(2);
  });
  expect(_getDrawings()).toHaveLength(0);
  _expectChip("County, Kern");

  answerLoad(READY);
  expect(await screen.findByText(BY_KERN)).toBeInTheDocument();
  _expectChip("County, Kern");
});

it("names the choice a page opens with before anything is drawn", async () => {
  source.load.mockReturnValue(new Promise(() => {}));
  source.getFields.mockReturnValue(new Promise(() => {}));
  _setup({ chosen: ["Kern"] });
  expect(
    await screen.findByRole("button", { name: "County, Kern" }),
  ).toBeInTheDocument();
});
