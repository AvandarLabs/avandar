// @vitest-environment happy-dom
import { Model } from "@avandar/models";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DataAgentDatasetCache } from "../../DataAgentDatasetCache";
import {
  createExplorerShowQuery,
  loadDataAgentDatasets,
} from "../dataAgentTurnHelpers";
import { createTurnOptions } from "./dataAgentTurnHelpers.fixtures";
import type { DataAgentTurnOptions } from "../../dataAgentConversation.types";

const { loadColumnCodesMock } = vi.hoisted(() => {
  return { loadColumnCodesMock: vi.fn() };
});

vi.mock("@/lib/dataDictionaries/loadColumnCodes/loadColumnCodes", () => {
  return { loadColumnCodes: loadColumnCodesMock };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/waitForAppliedSqlOutcome/waitForAppliedSqlOutcome",
  () => {
    return {
      waitForAppliedSqlOutcome: vi.fn().mockResolvedValue("rows"),
      readAppliedSqlResult: () => {
        return {
          result: {
            columns: [
              { name: "state", dataType: "varchar" },
              { name: "cases", dataType: "bigint" },
            ],
            data: [
              { state: "Ohio", cases: 3 },
              { state: "Utah", cases: 2 },
              { state: "Iowa", cases: 1 },
            ],
            numRows: 3,
          },
        };
      },
    };
  },
);

describe("createExplorerShowQuery", () => {
  it("ignores a query approved after the turn was superseded", async () => {
    const turn = createTurnOptions();
    let isSuperseded = false;
    const showQuery = createExplorerShowQuery({
      ...turn,
      isStale: () => {
        return isSuperseded;
      },
    });
    isSuperseded = true;
    const outcome = await showQuery({ sql: "select 1", summary: "cases" });

    expect(turn.dataExplorerDispatch.setRawSql).not.toHaveBeenCalled();
    expect(turn.dataExplorerDispatch.applyChatQueryViz).not.toHaveBeenCalled();
    expect(outcome.kind).toBe("failed");
  });

  it("returns the first rows, in column order, when a preview is asked for", async () => {
    const showQuery = createExplorerShowQuery(createTurnOptions());

    const outcome = await showQuery({
      sql: "select 1",
      summary: "cases",
      previewRowCount: 2,
    });

    expect(outcome).toMatchObject({
      kind: "rows",
      rowCount: 3,
      previewRows: [
        ["Ohio", 3],
        ["Utah", 2],
      ],
    });
  });

  it("labels the explorer's prompt with mention names, never tokens", async () => {
    const ref = {
      gadgetType: "dataset",
      gadgetId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
      subId: null,
    } as const;
    const turn: DataAgentTurnOptions = {
      ...createTurnOptions(),
      apiMessages: [
        Model.make("ChatClientMessage", {
          role: "user",
          content: `Totals for ${ChatMentionToken.buildToken(ref)}`,
        }),
      ],
      gadgetContext: {
        attachedRefs: [],
        contexts: new Map([
          [
            ChatMentionToken.buildRefKey(ref),
            { kind: "dataset", ref, name: "US deaths" },
          ],
        ]),
      },
    };

    await createExplorerShowQuery(turn)({ sql: "select 1", summary: "s" });

    expect(turn.dataExplorerDispatch.setNlPrompt).toHaveBeenCalledWith(
      "Totals for @US deaths",
    );
  });

  it("labels the explorer's prompt with the turn's question label", async () => {
    const turn: DataAgentTurnOptions = {
      ...createTurnOptions(),
      apiMessages: [
        Model.make("ChatClientMessage", {
          role: "user",
          content: 'Totals for @"US deaths"',
        }),
      ],
      questionLabel: "Totals for @US deaths",
    };

    await createExplorerShowQuery(turn)({ sql: "select 1", summary: "s" });

    expect(turn.dataExplorerDispatch.setNlPrompt).toHaveBeenCalledWith(
      "Totals for @US deaths",
    );
  });

  it("tells the explorer an answer without a chart came from the chat", async () => {
    const turn = createTurnOptions();

    await createExplorerShowQuery(turn)({ sql: "select 1", summary: "s" });

    expect(turn.dataExplorerDispatch.applyChatQueryViz).toHaveBeenCalledWith(
      undefined,
    );
  });

  it("treats an unknown chart name as a plain query", async () => {
    const turn = createTurnOptions();
    await createExplorerShowQuery(turn)({
      sql: "select 1",
      summary: "cases",
      chart: "histogram",
    });
    expect(turn.dataExplorerDispatch.applyChatQueryViz).toHaveBeenCalledWith(
      undefined,
    );
  });

  it("tells the explorer which chart an answer asked for", async () => {
    const turn = createTurnOptions();

    await createExplorerShowQuery(turn)({
      sql: "select 1",
      summary: "s",
      chart: "bar",
    });

    expect(turn.dataExplorerDispatch.applyChatQueryViz).toHaveBeenCalledWith(
      "bar",
    );
  });

  it("returns no rows when no preview is asked for", async () => {
    const showQuery = createExplorerShowQuery(createTurnOptions());

    const outcome = await showQuery({ sql: "select 1", summary: "cases" });

    expect(outcome).not.toHaveProperty("previewRows");
  });
});

describe("loadDataAgentDatasets", () => {
  const WORKSPACE_ID = "workspace-1" as DataAgentTurnOptions["workspaceId"];
  const DATASET = {
    id: "dataset-1",
    name: "cases.csv",
    columns: [{ name: "cases", dataType: "bigint" }],
  };

  beforeEach(() => {
    loadColumnCodesMock.mockResolvedValue(new Map());
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
  });

  it("gives a column the code list a dictionary attaches to it", async () => {
    vi.spyOn(DatasetClient, "getAllDatasetsWithColumns").mockResolvedValue([
      {
        id: "dataset-1",
        name: "line list",
        columns: [{ id: "col-gender", name: "GENDER", dataType: "bigint" }],
      },
    ] as never);
    loadColumnCodesMock.mockResolvedValue(
      new Map([
        [
          "col-gender",
          {
            direction: "decode",
            pairs: [
              {
                code: "2",
                label: "Female",
                acceptedSpellings: [],
                isMissing: false,
              },
            ],
            description: "Sex on the report.",
          },
        ],
      ]),
    );

    const datasets = await loadDataAgentDatasets(WORKSPACE_ID);

    expect(datasets[0]?.columns[0]?.codes).toEqual({
      direction: "decode",
      pairs: [
        { code: "2", label: "Female", acceptedSpellings: [], isMissing: false },
      ],
      description: "Sex on the report.",
    });
  });

  it("keeps what it loads online for later", async () => {
    vi.spyOn(DatasetClient, "getAllDatasetsWithColumns").mockResolvedValue([
      DATASET,
    ] as never);

    await loadDataAgentDatasets(WORKSPACE_ID);

    expect(DataAgentDatasetCache.read(WORKSPACE_ID)).toEqual([DATASET]);
  });

  it("answers from the kept copy when the server cannot be reached", async () => {
    DataAgentDatasetCache.write(WORKSPACE_ID, [DATASET]);
    vi.spyOn(DatasetClient, "getAllDatasetsWithColumns").mockRejectedValue(
      new Error("Failed to fetch"),
    );

    await expect(loadDataAgentDatasets(WORKSPACE_ID)).resolves.toEqual([
      DATASET,
    ]);
  });

  it("omits repeated datasets in a snapshot cached before deduplication", async () => {
    DataAgentDatasetCache.write(WORKSPACE_ID, [DATASET, DATASET]);
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);

    await expect(loadDataAgentDatasets(WORKSPACE_ID)).resolves.toEqual([
      DATASET,
    ]);
  });

  it("does not call the server while the browser is offline", async () => {
    DataAgentDatasetCache.write(WORKSPACE_ID, [DATASET]);
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const fetchDatasets = vi.spyOn(DatasetClient, "getAllDatasetsWithColumns");

    await expect(loadDataAgentDatasets(WORKSPACE_ID)).resolves.toEqual([
      DATASET,
    ]);
    expect(fetchDatasets).not.toHaveBeenCalled();
  });
});
