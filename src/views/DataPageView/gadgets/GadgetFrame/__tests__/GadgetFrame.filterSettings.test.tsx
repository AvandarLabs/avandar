/**
 * The "Filters" section of both settings forms, and where focus goes as a
 * block's own filter comes and goes.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { makeStubDataSource } from "../../data/makeStubDataSource.testUtils";
import { GadgetFrame } from "../GadgetFrame";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

const ids = vi.hoisted(() => {
  return { A: "00000000-0000-4000-8000-000000000001" };
});
const { A } = ids;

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
vi.mock("@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets", () => {
  return {
    useSetupDatasets: () => {
      return [
        {
          id: ids.A,
          name: "Cases",
          columns: [
            {
              name: "county",
              dataType: "varchar",
              detectedDataType: "VARCHAR",
            },
          ],
        },
      ];
    },
  };
});
vi.mock(
  "@/components/VisualizationContainer/VisualizationContainer",
  () => {
    return {
      VisualizationContainer: () => {
        return <div data-testid="chart" />;
      },
    };
  },
);

const COUNTY: DataPageDocument.Filter = {
  id: "county",
  label: "County",
  targets: [{ datasetId: A, columnName: "county" }],
  mode: "select_multi",
  options: [],
  defaults: [],
};

const SQL = `SELECT count(*) AS n FROM "${A}"`;
const BLOCKS: Record<"chart" | "number", DataPageDocument.GadgetBlock> = {
  chart: {
    id: "chart",
    type: "gadget",
    kind: "chart",
    settings: {
      query: { sql: SQL },
      columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
    },
  },
  number: {
    id: "number",
    type: "gadget",
    kind: "number",
    settings: { query: { sql: SQL } },
  },
};

const onChange = vi.fn();
const data = makeStubDataSource({
  load: async () => {
    return {
      status: "ready",
      result: {
        type: "rows",
        rows: {
          ...QueryResult.makeEmpty(),
          columns: [{ name: "n", dataType: "bigint" }],
          data: [{ n: 3 }],
          numRows: 1,
        },
      },
    };
  },
});

// The settings forms load when first opened, which can outlast a test's wait.
beforeAll(async () => {
  await import("@/views/DataPageView/gadgets/ChartGadget/ChartGadgetSettings");
  await import("@/views/DataPageView/gadgets/NumberGadget/NumberGadgetSettings");
}, 60_000);

beforeEach(() => {
  vi.clearAllMocks();
});

/** A frame whose block keeps what is changed, as on a page. */
function _Frame({
  initial,
}: Readonly<{ initial: DataPageDocument.GadgetBlock }>) {
  const [block, setBlock] = useState(initial);
  return (
    <GadgetFrame
      block={block}
      data={data}
      mode="edit"
      scope={BlockFilterScope.empty}
      filters={[COUNTY]}
      onChange={(changes) => {
        onChange(changes);
        setBlock((current) => {
          return { ...current, ...changes };
        });
      }}
      onChoose={vi.fn()}
      onChangeFilter={vi.fn()}
    />
  );
}

function _renderFrame(block: DataPageDocument.GadgetBlock) {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <_Frame initial={block} />
    </QueryClientProvider>,
  );
}

async function _openSettings(name: string): Promise<void> {
  fireEvent.click(await screen.findByRole("button", { name }));
}

/** Longer than a popover waits before it gives focus back. */
async function _letFocusSettle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
  });
}

it.each([
  ["chart", "Edit chart"],
  ["number", "Edit number"],
] as const)(
  "turns a page filter off for a %s from its settings",
  async (kind, button) => {
    _renderFrame(BLOCKS[kind]);
    await _openSettings(button);
    expect(await screen.findByText("Filters")).toBeVisible();
    const follow = screen.getByRole("switch", { name: "Follow County" });
    fireEvent.click(follow);
    expect(onChange).toHaveBeenCalledWith({
      pageFilters: { except: ["county"] },
    });
    await waitFor(() => {
      expect(follow).not.toBeChecked();
    });
  },
);

it("opens a filter added for the block, and keeps focus in it", async () => {
  _renderFrame(BLOCKS.number);
  await _openSettings("Edit number");
  const add = await screen.findByRole("button", {
    name: "Only for this block",
  });
  add.focus();
  fireEvent.click(add);
  fireEvent.click(await screen.findByRole("option", { name: /^county/ }));

  const chip = await screen.findByRole("button", { name: "county, All" });
  const popover = await screen.findByRole("dialog", { name: "county" });
  await _letFocusSettle();
  expect(chip).toHaveAttribute("aria-expanded", "true");
  expect(popover.contains(document.activeElement)).toBe(true);
  // The settings make way for the new filter.
  await waitFor(() => {
    expect(screen.queryByRole("switch", { name: "Follow County" })).toBeNull();
  });
  expect(popover.contains(document.activeElement)).toBe(true);
});

it("keeps the settings open as Escape closes the list opened in them", async () => {
  _renderFrame(BLOCKS.number);
  await _openSettings("Edit number");
  const add = await screen.findByRole("button", {
    name: "Only for this block",
  });
  fireEvent.click(add);
  const list = await screen.findByRole("dialog", {
    name: "Filter this block by",
  });
  await waitFor(() => {
    expect(list.contains(document.activeElement)).toBe(true);
  });
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  await _letFocusSettle();

  await waitFor(() => {
    expect(
      screen.queryByRole("dialog", { name: "Filter this block by" }),
    ).toBeNull();
  });
  expect(screen.getByRole("switch", { name: "Follow County" })).toBeVisible();
  expect(add).toHaveFocus();
});

it("leaves focus on the block as its own filter is removed", async () => {
  _renderFrame({
    ...BLOCKS.number,
    ownFilters: [{ ...COUNTY, id: "own", defaults: ["Kern"] }],
  });
  fireEvent.click(
    await screen.findByRole("button", { name: "County, Kern" }),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Filter settings" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Remove filter" }));
  await _letFocusSettle();
  expect(screen.getByRole("region")).toHaveFocus();
});
