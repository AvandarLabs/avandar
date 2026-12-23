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

  it("omits add_dashboard_block on offline map turns even with dashboard context", async () => {
    const { llm, requests } = createLlm([
      '{"action":"reply","text":"Reconnect to use saved maps."}',
      '{"action":"reply","text":"Reconnect to add saved maps."}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host: createHost(),
      llm,
      models: { answer: "answer-model", router: "router-model" },
      contextWindow: 8192,
      today: "2026-11-11",
      workspaceSlug: "acme",
    });
    const [explorerTurn, dashboardMapTurn] = buildTurnTexts([
      {
        message: "¿Y un mapa de dónde vienen las solicitudes?",
        page: EXPLORER_PAGE,
      },
      {
        message: "Add a map of cases to this dashboard",
        page: DASHBOARD_PAGE,
      },
    ]);

    await agent.ask({ message: explorerTurn! });
    await agent.ask({ message: dashboardMapTurn! });

    expect(JSON.stringify(requests[0]?.jsonSchema)).not.toContain(
      "add_dashboard_block",
    );
    expect(JSON.stringify(requests[1]?.jsonSchema)).not.toContain(
      "add_dashboard_block",
    );
    expect(JSON.stringify(requests[1]?.jsonSchema)).toContain('"reply"');
    expect(requests[1]?.messages[0]?.content).not.toMatch(
      /Never answer a data question without/i,
    );
    expect(requests[1]?.messages[0]?.content).not.toContain(
      "call add_dashboard_block",
    );

    const planNoRouter = createLlm([
      '{"action":"reply","text":"Reconnect to add saved maps."}',
    ]);
    const planAgent = createOfflineDataAgent({
      datasets: [US],
      host: createHost(),
      llm: planNoRouter.llm,
      models: { answer: "answer-model" },
      contextWindow: 8192,
      today: "2026-11-11",
      queryStyle: "plan",
      workspaceSlug: "acme",
    });
    const [planMapTurn] = buildTurnTexts([
      { message: "show a map of total requests", page: DASHBOARD_PAGE },
    ]);
    await planAgent.ask({ message: planMapTurn! });
    expect(JSON.stringify(planNoRouter.requests[0]?.jsonSchema)).toContain(
      '"reply"',
    );
    expect(JSON.stringify(planNoRouter.requests[0]?.jsonSchema)).not.toContain(
      "add_dashboard_block",
    );
    expect(planNoRouter.requests[0]?.messages[0]?.content).not.toMatch(
      /Never answer a data question without/i,
    );
  });

  it("offers add_dashboard_block again on a later heading turn", async () => {
    const { llm, requests } = createLlm([
      '{"action":"reply","text":"Reconnect to add saved maps."}',
      '{"action":"add_dashboard_block","args":{"dashboard":"current","block":{"kind":"HeadingBlock","text":"Summary"},"summary":"Added heading."}}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host: createHost(),
      llm,
      models: { answer: "answer-model", router: "router-model" },
      contextWindow: 8192,
      today: "2026-11-11",
      workspaceSlug: "acme",
    });
    const [dashboardMapTurn, dashboardHeadingTurn] = buildTurnTexts([
      {
        message: "Add a map of cases to this dashboard",
        page: DASHBOARD_PAGE,
      },
      {
        message: "Add a heading Summary to this dashboard",
        page: DASHBOARD_PAGE,
      },
    ]);

    await agent.ask({ message: dashboardMapTurn! });
    await agent.ask({ message: dashboardHeadingTurn! });

    expect(JSON.stringify(requests[1]?.jsonSchema)).toContain(
      "add_dashboard_block",
    );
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
