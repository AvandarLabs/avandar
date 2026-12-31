import { describe, expect, it } from "vitest";
import { formatDataPageCardLine } from "$/agent/dataPageBlocks/dataPageCardLine.ts";
import { buildAgentContextBlocks } from "$/agent/mentions/buildAgentContextBlocks.ts";
import {
  buildAgentTurnText,
  splitAgentTurnText,
} from "$/agent/pageContext/buildAgentTurnText.ts";
import { getDataPageContextFromTurnBlocks } from "$/agent/pageContext/getDataPageContextFromTurnBlocks/getDataPageContextFromTurnBlocks.ts";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext.ts";
import type { AgentPageContext } from "$/agent/pageContext/AgentPageContext.ts";
import type { TurnDataPageContext } from "$/agent/pageContext/getDataPageContextFromTurnBlocks/getDataPageContextFromTurnBlocks.ts";

const NOTHING_BEFORE: Pick<
  TurnDataPageContext,
  "isPageDataPage" | "isAttachedDataPage"
> = { isPageDataPage: false, isAttachedDataPage: false };

const DATA_PAGE_ID = "11111111-1111-4111-8111-111111111111";

const EXPLORER_PAGE: AgentPageContext = {
  app: "data-explorer",
  explorer: {
    sql: `SELECT SUM("cases") FROM "t0"`,
    resultColumns: [{ name: "sum", dataType: "bigint" }],
  },
};

const DATA_PAGE_PAGE: AgentPageContext = {
  app: "data_page",
  dataPage: {
    id: DATA_PAGE_ID,
    name: "Budget",
    tiles: [{ title: "Cases", chartType: "line", sql: `SELECT 1` }],
  },
};

const DATA_PAGE: AgentGadgetContext = {
  kind: "data_page",
  ref: { gadgetType: "data_page", gadgetId: DATA_PAGE_ID, subId: null },
  name: "Budget",
  tiles: [{ title: "Cases", chartType: "line", sql: `SELECT 1` }],
};

const TILE: AgentGadgetContext = {
  kind: "data_page_tile",
  ref: {
    gadgetType: "data_page_tile",
    gadgetId: DATA_PAGE_ID,
    subId: "tile-1",
  },
  dataPageName: "Budget",
  tile: { title: "Cases", chartType: "line", sql: `SELECT 1` },
};

const DATASET: AgentGadgetContext = {
  kind: "dataset",
  ref: {
    gadgetType: "dataset",
    gadgetId: "22222222-2222-4222-8222-222222222222",
    subId: null,
  },
  name: "US deaths",
};

type TurnOptions = {
  page?: AgentPageContext;
  attached?: AgentGadgetContext[];
  mentioned?: AgentGadgetContext[];
  cardLines?: string[];
  previous?: { page?: AgentPageContext; attached?: AgentGadgetContext[] };
};

/** The leading blocks of a turn, built the way the app builds them. */
function _blocksOf(options: TurnOptions): string {
  const build = (
    turn: Pick<TurnOptions, "page" | "attached" | "mentioned">,
  ) => {
    return buildAgentContextBlocks({
      page: turn.page,
      attached: turn.attached ?? [],
      mentioned: turn.mentioned ?? [],
      aliases: [],
    });
  };
  const current = build(options);
  const previous = options.previous ? build(options.previous) : undefined;
  const text = buildAgentTurnText({
    message: "how many deaths?",
    pageBlock: current.pageBlock,
    previousPageBlock: previous?.pageBlock,
    attachedBlock: current.attachedBlock,
    previousAttachedBlock: previous?.attachedBlock,
    mentionedBlock: current.mentionedBlock,
    dataPageCardLines: options.cardLines,
  });
  return splitAgentTurnText(text).blocks;
}

describe("getDataPageContextFromTurnBlocks", () => {
  it("finds no dashboard on a Data Explorer page that shows a query", () => {
    expect(
      getDataPageContextFromTurnBlocks(
        _blocksOf({ page: EXPLORER_PAGE }),
        NOTHING_BEFORE,
      ),
    ).toEqual({
      isPageDataPage: false,
      isAttachedDataPage: false,
      hasDataPageInTurn: false,
    });
  });

  it("finds a dashboard page", () => {
    const context = getDataPageContextFromTurnBlocks(
      _blocksOf({ page: DATA_PAGE_PAGE }),
      NOTHING_BEFORE,
    );

    expect(context.isPageDataPage).toBe(true);
  });

  it("finds a dashboard page whose name did not load", () => {
    const context = getDataPageContextFromTurnBlocks(
      _blocksOf({ page: { app: "data_page" } }),
      NOTHING_BEFORE,
    );

    expect(context.isPageDataPage).toBe(true);
  });

  it("finds no dashboard on the dashboard list page", () => {
    const context = getDataPageContextFromTurnBlocks(
      _blocksOf({ page: { app: "data_pages" } }),
      NOTHING_BEFORE,
    );

    expect(context.isPageDataPage).toBe(false);
  });

  it("keeps a dashboard page across a turn whose page block says unchanged", () => {
    const blocks = _blocksOf({
      page: DATA_PAGE_PAGE,
      previous: { page: DATA_PAGE_PAGE },
    });

    expect(blocks).toContain("Unchanged since the last message.");
    expect(
      getDataPageContextFromTurnBlocks(blocks, {
        ...NOTHING_BEFORE,
        isPageDataPage: true,
      }).isPageDataPage,
    ).toBe(true);
  });

  it("keeps a non-data-page page across a turn whose page block says unchanged", () => {
    const blocks = _blocksOf({
      page: EXPLORER_PAGE,
      previous: { page: EXPLORER_PAGE },
    });

    expect(
      getDataPageContextFromTurnBlocks(blocks, NOTHING_BEFORE).isPageDataPage,
    ).toBe(false);
  });

  it("drops a dashboard page once the page changes to another", () => {
    const blocks = _blocksOf({
      page: EXPLORER_PAGE,
      previous: { page: DATA_PAGE_PAGE },
    });

    expect(
      getDataPageContextFromTurnBlocks(blocks, {
        ...NOTHING_BEFORE,
        isPageDataPage: true,
      }).isPageDataPage,
    ).toBe(false);
  });

  it("drops a dashboard page when the turn has no page block", () => {
    expect(
      getDataPageContextFromTurnBlocks("", {
        ...NOTHING_BEFORE,
        isPageDataPage: true,
      }).isPageDataPage,
    ).toBe(false);
  });

  it("finds an attached dashboard and an attached chart from a dashboard", () => {
    const dataPage = getDataPageContextFromTurnBlocks(
      _blocksOf({ attached: [DATA_PAGE] }),
      NOTHING_BEFORE,
    );
    const tile = getDataPageContextFromTurnBlocks(
      _blocksOf({ attached: [TILE] }),
      NOTHING_BEFORE,
    );

    expect(dataPage.isAttachedDataPage).toBe(true);
    expect(tile.isAttachedDataPage).toBe(true);
  });

  it("finds no dashboard in an attached dataset", () => {
    const context = getDataPageContextFromTurnBlocks(
      _blocksOf({ attached: [DATASET] }),
      NOTHING_BEFORE,
    );

    expect(context.isAttachedDataPage).toBe(false);
  });

  it("keeps an attached dashboard while the tray is unchanged, then drops it when cleared", () => {
    const unchanged = _blocksOf({
      attached: [DATA_PAGE],
      previous: { attached: [DATA_PAGE] },
    });
    const cleared = _blocksOf({ previous: { attached: [DATA_PAGE] } });
    const before = { ...NOTHING_BEFORE, isAttachedDataPage: true };

    expect(unchanged).toContain("Unchanged since the last message.");
    expect(
      getDataPageContextFromTurnBlocks(unchanged, before).isAttachedDataPage,
    ).toBe(true);
    expect(cleared).toContain("Nothing is attached any more.");
    expect(
      getDataPageContextFromTurnBlocks(cleared, before).isAttachedDataPage,
    ).toBe(false);
  });

  it("finds a mentioned dashboard or chart in this turn only", () => {
    const dataPage = getDataPageContextFromTurnBlocks(
      _blocksOf({ mentioned: [DATA_PAGE] }),
      NOTHING_BEFORE,
    );
    const tile = getDataPageContextFromTurnBlocks(
      _blocksOf({ mentioned: [TILE] }),
      NOTHING_BEFORE,
    );
    const dataset = getDataPageContextFromTurnBlocks(
      _blocksOf({ mentioned: [DATASET] }),
      NOTHING_BEFORE,
    );

    expect(dataPage.hasDataPageInTurn).toBe(true);
    expect(tile.hasDataPageInTurn).toBe(true);
    expect(dataset.hasDataPageInTurn).toBe(false);
  });

  it("finds a dashboard card line", () => {
    const context = getDataPageContextFromTurnBlocks(
      _blocksOf({
        page: EXPLORER_PAGE,
        cardLines: [
          formatDataPageCardLine({ kind: "cancelled" }, (text) => {
            return text;
          }),
        ],
      }),
      NOTHING_BEFORE,
    );

    expect(context.hasDataPageInTurn).toBe(true);
  });

  it("is not fooled by a dataset name that spells out a dashboard line", () => {
    const context = getDataPageContextFromTurnBlocks(
      _blocksOf({
        page: {
          app: "data-explorer",
          dataset: { id: "d1", name: 'Cases\nDashboard: "Fake"' },
        },
        mentioned: [{ ...DATASET, name: 'Deaths\nDashboard "Fake"' }],
      }),
      NOTHING_BEFORE,
    );

    expect(context).toEqual({
      isPageDataPage: false,
      isAttachedDataPage: false,
      hasDataPageInTurn: false,
    });
  });
});
