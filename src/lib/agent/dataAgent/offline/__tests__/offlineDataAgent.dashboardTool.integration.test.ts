import { describe, expect, it, vi } from "vitest";
import {
  buildTurnTexts,
  CANCELLED_CARD_LINE,
  createHost,
  createLlm,
  DASHBOARD,
  DASHBOARD_PAGE,
  EXPLORER_PAGE,
  EXPLORER_PAGE_WITH_QUERY,
  US,
} from "@/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.fixtures";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import { findQuestionValues } from "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues";
import type { LocalLlmRequest } from "@/lib/agent/localModels/LocalLlm";

vi.mock(
  "@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/classifyOfflineMessageHelpers",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/classifyOfflineMessageHelpers")
      >();
    return {
      ...actual,
      classifyOfflineMessage: vi.fn(actual.classifyOfflineMessage),
    };
  },
);

vi.mock(
  "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues")
      >();
    return {
      ...actual,
      findQuestionValues: vi.fn(actual.findQuestionValues),
    };
  },
);

/**
 * Asks the offline agent each turn in order, with a model that runs one
 * query and then replies, and reports for each turn whether the model's
 * first request offered `add_dashboard_block`.
 */
async function _offersDashboardToolOnEachTurn(
  turnTexts: readonly string[],
): Promise<boolean[]> {
  const { llm, requests } = createLlm(
    turnTexts.flatMap(() => {
      return [
        '{"action":"run_query","args":{"sql":"SELECT 1 FROM \\"t0\\"","summary":"Deaths."}}',
        '{"action":"reply","text":"Done."}',
      ];
    }),
  );
  const agent = createOfflineDataAgent({
    datasets: [US],
    host: createHost(),
    llm,
    models: { answer: "answer-model", router: "router-model" },
    contextWindow: 8192,
    today: "2026-11-11",
  });
  const offered: boolean[] = [];
  for (const turnText of turnTexts) {
    const firstRequestIndex = requests.length;
    await agent.ask({ message: turnText });
    offered.push(
      JSON.stringify(requests[firstRequestIndex]?.jsonSchema).includes(
        "add_dashboard_block",
      ),
    );
  }
  return offered;
}

describe("offline dashboard tool", () => {
  it("is not offered on a plain question", async () => {
    expect(
      await _offersDashboardToolOnEachTurn(["how many deaths in total?"]),
    ).toEqual([false]);
  });

  it("is not offered on a plain question on a Data Explorer page", async () => {
    expect(
      await _offersDashboardToolOnEachTurn(
        buildTurnTexts([
          { message: "how many deaths in total?", page: EXPLORER_PAGE },
          {
            message: "how many deaths in Ohio?",
            page: EXPLORER_PAGE_WITH_QUERY,
          },
        ]),
      ),
    ).toEqual([false, false]);
  });

  it("is not offered on a map page", async () => {
    expect(
      await _offersDashboardToolOnEachTurn(
        buildTurnTexts([
          { message: "how many deaths in total?", page: { app: "map" } },
        ]),
      ),
    ).toEqual([false]);
  });

  it("supports offline rename, nested block position, and missing-title clarification without forcing SQL", async () => {
    const checkQuery = vi.fn();
    const renameDashboard = vi
      .fn()
      .mockResolvedValue({ kind: "added_to_editor" });
    const addDashboardBlock = vi
      .fn()
      .mockResolvedValue({ kind: "added_to_editor" });
    const { llm, requests } = createLlm([
      '{"action":"rename_dashboard","args":{"dashboard":"current","title":"Solicitudes Fundacion Oli"}}',
      '{"action":"add_dashboard_block","args":{"dashboard":"current","block":{"kind":"HeadingBlock","text":"Resumen","level":2,"position":{"before":"b2"}},"summary":"Added heading."}}',
      '{"action":"reply","text":"What title would you like for this dashboard?"}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host: createHost({ checkQuery, renameDashboard, addDashboardBlock }),
      llm,
      models: { answer: "answer-model" },
      contextWindow: 8192,
      today: "2026-11-11",
    });
    const turns = buildTurnTexts([
      {
        message: "Ponle de titulo Solicitudes Fundacion Oli",
        page: DASHBOARD_PAGE,
      },
      { message: "Add a heading before b2", page: DASHBOARD_PAGE },
      { message: "Rename this dashboard", page: DASHBOARD_PAGE },
    ]);

    await agent.ask({ message: turns[0]! });
    await agent.ask({ message: turns[1]! });
    const clarify = await agent.ask({ message: turns[2]! });

    expect(renameDashboard).toHaveBeenCalledWith({
      dashboard: "current",
      title: "Solicitudes Fundacion Oli",
      signal: expect.any(AbortSignal),
    });
    expect(addDashboardBlock).toHaveBeenCalledWith({
      signal: expect.any(AbortSignal),
      dashboard: "current",
      block: expect.objectContaining({
        kind: "HeadingBlock",
        position: { before: "b2" },
      }),
    });
    expect(checkQuery).not.toHaveBeenCalled();
    expect(clarify.text).toContain("What title");
    expect(JSON.stringify(requests[0]?.jsonSchema)).toContain(
      "rename_dashboard",
    );
  });

  it.each([
    ["on a dashboard page", { page: DASHBOARD_PAGE }],
    [
      "when a dashboard is mentioned",
      { page: EXPLORER_PAGE, mentioned: [DASHBOARD] },
    ],
    [
      "when a dashboard is attached",
      { page: EXPLORER_PAGE, attached: [DASHBOARD] },
    ],
    [
      "when the turn has a dashboard card line",
      { page: EXPLORER_PAGE, cardLines: [CANCELLED_CARD_LINE] },
    ],
  ])("is offered %s", async (_name, turn) => {
    expect(
      await _offersDashboardToolOnEachTurn(
        buildTurnTexts([{ message: "how many deaths in total?", ...turn }]),
      ),
    ).toEqual([true]);
  });

  it("is offered when the message names a dashboard", async () => {
    expect(
      await _offersDashboardToolOnEachTurn([
        "Add a heading to the Budget dashboard",
      ]),
    ).toEqual([true]);
  });

  it("goes away again on the next plain question", async () => {
    expect(
      await _offersDashboardToolOnEachTurn([
        "Add a heading to the Budget dashboard",
        "how many deaths in total?",
        ...buildTurnTexts([
          { message: "how many deaths in total?", page: DASHBOARD_PAGE },
        ]),
      ]),
    ).toEqual([true, false, true]);
  });

  it("stays offered while the user stays on a dashboard page, then goes away", async () => {
    const turnTexts = buildTurnTexts([
      { message: "how many deaths in total?", page: DASHBOARD_PAGE },
      { message: "how many deaths in Ohio?", page: DASHBOARD_PAGE },
      { message: "how many deaths in Utah?", page: EXPLORER_PAGE },
    ]);

    expect(turnTexts[1]).toContain("Unchanged since the last message.");
    expect(await _offersDashboardToolOnEachTurn(turnTexts)).toEqual([
      true,
      true,
      false,
    ]);
  });

  it("stays offered while a dashboard stays attached, then goes away", async () => {
    const turnTexts = buildTurnTexts([
      {
        message: "how many deaths?",
        page: EXPLORER_PAGE,
        attached: [DASHBOARD],
      },
      {
        message: "how many deaths in Ohio?",
        page: EXPLORER_PAGE,
        attached: [DASHBOARD],
      },
      { message: "how many deaths in Utah?", page: EXPLORER_PAGE },
    ]);

    expect(await _offersDashboardToolOnEachTurn(turnTexts)).toEqual([
      true,
      true,
      false,
    ]);
  });
});

/**
 * An offline agent with a router, whose local model fails while `isDown` is
 * set, and the requests its model received.
 */
function _createFlakyOfflineAgent(): {
  agent: ReturnType<typeof createOfflineDataAgent>;
  requests: LocalLlmRequest[];
  setIsDown: (isDown: boolean) => void;
} {
  const { llm, requests } = createLlm([]);
  let isDown = false;
  const agent = createOfflineDataAgent({
    datasets: [US],
    host: createHost(),
    llm: {
      complete: async (request) => {
        if (isDown) {
          throw new Error("engine down");
        }
        return llm.complete(request);
      },
    },
    models: { answer: "answer-model", router: "router-model" },
    contextWindow: 8192,
    today: "2026-11-11",
  });
  return {
    agent,
    requests,
    setIsDown: (nextIsDown) => {
      isDown = nextIsDown;
    },
  };
}

/** Whether a model request listed `add_dashboard_block`. */
function _offersDashboardTool(request: LocalLlmRequest | undefined): boolean {
  return JSON.stringify(request?.jsonSchema).includes("add_dashboard_block");
}

describe("offline dashboard tool after a failed turn", () => {
  it("stays offered when a turn failed before the model had its text", async () => {
    const { agent, requests } = _createFlakyOfflineAgent();
    // The failed turn never reached the model, so the app's memory is still
    // the first turn's and the third turn's page reads unchanged.
    const [firstText, unchangedThirdText] = buildTurnTexts([
      { message: "how many deaths in total?", page: DASHBOARD_PAGE },
      { message: "how many deaths in Utah?", page: DASHBOARD_PAGE },
    ]);
    const [explorerText] = buildTurnTexts([
      { message: "how many deaths in Ohio?", page: EXPLORER_PAGE },
    ]);
    await agent.ask({ message: firstText! });
    vi.mocked(findQuestionValues).mockRejectedValueOnce(
      new Error("host failed"),
    );
    await expect(agent.ask({ message: explorerText! })).rejects.toThrow(
      "host failed",
    );

    const firstRequestIndex = requests.length;
    await agent.ask({ message: unchangedThirdText! });

    expect(unchangedThirdText).toContain("Unchanged since the last message.");
    expect(_offersDashboardTool(requests[firstRequestIndex])).toBe(true);
  });

  it("follows the turn the model heard when its call then failed", async () => {
    const { agent, requests, setIsDown } = _createFlakyOfflineAgent();
    const [dashboardText, explorerText, unchangedExplorerText] = buildTurnTexts(
      [
        { message: "how many deaths in total?", page: DASHBOARD_PAGE },
        { message: "how many deaths in Ohio?", page: EXPLORER_PAGE },
        { message: "how many deaths in Utah?", page: EXPLORER_PAGE },
      ],
    );
    await agent.ask({ message: dashboardText! });
    setIsDown(true);
    await expect(agent.ask({ message: explorerText! })).rejects.toThrow(
      "engine down",
    );
    setIsDown(false);

    const firstRequestIndex = requests.length;
    await agent.ask({ message: unchangedExplorerText! });

    expect(unchangedExplorerText).toContain(
      "Unchanged since the last message.",
    );
    expect(_offersDashboardTool(requests[firstRequestIndex])).toBe(false);
  });
});
