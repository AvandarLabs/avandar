import { vi } from "vitest";
import { formatDashboardCardLine } from "$/agent/dashboardBlocks/dashboardCardLine";
import { buildAgentContextBlocks } from "$/agent/mentions/buildAgentContextBlocks";
import { buildAgentTurnText } from "$/agent/pageContext/buildAgentTurnText";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext";
import type { AgentPageContext } from "$/agent/pageContext/AgentPageContext";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { OfflineDatasetProfile } from "@/lib/agent/dataAgent/offline/profileOfflineDatasets/profileOfflineDatasets";
import type {
  LocalLlm,
  LocalLlmRequest,
} from "@/lib/agent/localModels/LocalLlm";

/** Us available to offline tests. */
export const US = {
  /** ID used by the offline test assertions. */
  id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
  /** Name used by the offline test assertions. */
  name: "us.csv",
  /** Columns used by the offline test assertions. */
  columns: [
    { name: "state", dataType: "varchar" },
    { name: "date", dataType: "date" },
    { name: "cases", dataType: "bigint" },
  ],
};

/** World available to offline tests. */
export const WORLD = {
  /** ID used by the offline test assertions. */
  id: "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb",
  /** Name used by the offline test assertions. */
  name: "world.csv",
  /** Columns used by the offline test assertions. */
  columns: [{ name: "country", dataType: "varchar" }],
};

/** A line list whose GENDER column has a code list attached. */
export const LINE_LIST = {
  /** ID used by the offline test assertions. */
  id: "cccccccc-3333-4333-8333-cccccccccccc",
  /** Name used by the offline test assertions. */
  name: "line list",
  /** Columns used by the offline test assertions. */
  columns: [
    {
      name: "GENDER",
      dataType: "bigint",
      codes: {
        direction: "decode" as const,
        pairs: [
          { code: "1", label: "Male", acceptedSpellings: [], isMissing: false },
          {
            code: "2",
            label: "Female",
            acceptedSpellings: ["F"],
            isMissing: false,
          },
          { code: "9", label: "", acceptedSpellings: [], isMissing: true },
        ],
      },
    },
    { name: "hosp_yn", dataType: "varchar" },
  ],
};

/** Answers the profile and lookup queries the offline agent sends. */
export function createHost(
  overrides: Partial<DataAgentHost> = {},
): DataAgentHost {
  return {
    readColumnValues: vi.fn(async (sql: string) => {
      if (sql.includes("concat_ws") && sql.includes(US.id)) {
        return ["120|2|2020-01-01|2020-12-31"];
      }
      if (sql.includes("concat_ws")) {
        return ["40|3"];
      }
      if (sql.includes("lower(")) {
        return sql.includes("'georgia'") ? ["Georgia"] : [];
      }
      return sql.includes('"state"') ? ["Georgia", "Ohio"] : ["Georgia"];
    }),
    showQuery: vi.fn().mockResolvedValue({
      kind: "rows",
      columns: [{ name: "cases", type: "BIGINT" }],
      rowCount: 1,
      previewRows: [[42]],
    }),
    askUser: vi.fn(),
    approveValuesForModel: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

/** Creates llm. */
export function createLlm(replies: readonly string[]): {
  llm: LocalLlm;
  requests: LocalLlmRequest[];
} {
  const requests: LocalLlmRequest[] = [];
  const queue = [...replies];
  return {
    requests,
    llm: {
      complete: async (request) => {
        requests.push(request);
        return {
          text: queue.shift() ?? '{"action":"reply","text":"Done."}',
          promptTokens: 1,
          completionTokens: 1,
        };
      },
    },
  };
}

/** A one-column dataset whose column holds `pairs` as codes. */
export function createCodedDataset(
  id: string,
  dataType: string,
  pairs: ReadonlyArray<{ code: string; label: string }>,
): {
  dataset: typeof LINE_LIST;
  profile: OfflineDatasetProfile;
} {
  const column = {
    name: "coded",
    dataType,
    codes: {
      direction: "decode" as const,
      pairs: pairs.map((pair) => {
        return { ...pair, acceptedSpellings: [], isMissing: false };
      }),
    },
  };
  return {
    dataset: { id, name: `dataset ${id}`, columns: [column] },
    profile: { datasetId: id, rowCount: 1, columns: [column] },
  };
}

/** Explorer page available to offline tests. */
export const EXPLORER_PAGE: AgentPageContext = { app: "data-explorer" };

/** The Data Explorer after an answer, showing its query and columns. */
export const EXPLORER_PAGE_WITH_QUERY: AgentPageContext = {
  app: "data-explorer",
  explorer: {
    sql: 'SELECT SUM("cases") FROM "t0"',
    resultColumns: [{ name: "sum", dataType: "bigint" }],
  },
};

/** Dashboard ID available to offline tests. */
export const DASHBOARD_ID = "dddddddd-4444-4444-8444-dddddddddddd";

/** Dashboard page available to offline tests. */
export const DASHBOARD_PAGE: AgentPageContext = {
  app: "dashboard",
  dashboard: {
    id: DASHBOARD_ID,
    name: "Budget",
    tiles: [{ title: "Cases", chartType: "line", sql: 'SELECT 1 FROM "t0"' }],
  },
};

/** Dashboard available to offline tests. */
export const DASHBOARD: AgentGadgetContext = {
  kind: "dashboard",
  ref: { gadgetType: "dashboard", gadgetId: DASHBOARD_ID, subId: null },
  name: "Budget",
  tiles: [{ title: "Cases", chartType: "line", sql: 'SELECT 1 FROM "t0"' }],
};

/** Dashboard tile available to offline tests. */
export const DASHBOARD_TILE: AgentGadgetContext = {
  kind: "dashboard_tile",
  ref: {
    gadgetType: "dashboard_tile",
    gadgetId: DASHBOARD_ID,
    subId: "tile-1",
  },
  dashboardName: "Budget",
  tile: { title: "Cases", chartType: "line", sql: 'SELECT 1 FROM "t0"' },
};

/** Cancelled card line available to offline tests. */
export const CANCELLED_CARD_LINE = formatDashboardCardLine(
  { kind: "cancelled" },
  (text) => {
    return text;
  },
);

/** Inputs accepted by turn. */
export type TurnInput = {
  message: string;
  page?: AgentPageContext;
  attached?: AgentGadgetContext[];
  mentioned?: AgentGadgetContext[];
  cardLines?: string[];
};

/**
 * The text of each turn of one conversation as the app builds it: the card
 * lines, the page, attached, and mentioned blocks, then the message. A page
 * or tray identical to the last turn's reads "unchanged".
 */
export function buildTurnTexts(turns: readonly TurnInput[]): string[] {
  let lastPageBlock: string | undefined;
  let lastAttachedBlock: string | undefined;
  return turns.map((turn) => {
    const blocks = buildAgentContextBlocks({
      page: turn.page,
      attached: turn.attached ?? [],
      mentioned: turn.mentioned ?? [],
      aliases: [],
    });
    const text = buildAgentTurnText({
      message: turn.message,
      pageBlock: blocks.pageBlock,
      previousPageBlock: lastPageBlock,
      attachedBlock: blocks.attachedBlock,
      previousAttachedBlock: lastAttachedBlock,
      mentionedBlock: blocks.mentionedBlock,
      dashboardCardLines: turn.cardLines,
    });
    lastPageBlock = blocks.pageBlock ?? lastPageBlock;
    lastAttachedBlock = blocks.attachedBlock;
    return text;
  });
}
