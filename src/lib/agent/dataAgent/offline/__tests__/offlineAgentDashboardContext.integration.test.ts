import { propEq } from "@avandar/utils";
import { describe, expect, it, vi } from "vitest";
import {
  buildTurnTexts,
  CANCELLED_CARD_LINE,
  createHost,
  createLlm,
  DASHBOARD,
  DASHBOARD_PAGE,
  DASHBOARD_TILE,
  EXPLORER_PAGE,
  US,
} from "@/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.fixtures";
import {
  classifyOfflineMessage,
  isDashboardEditRequest,
  routeOfflineMessageByRules,
} from "@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/classifyOfflineMessageHelpers";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import { findQuestionValues } from "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues";

// Wrap the router and value matcher so a test can read what they were given.
// Each still runs its real implementation.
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
 * Asks the offline agent one turn and reports the message the router was
 * given, the question the value matcher read, the text the answer model
 * read as the user's turn, and the system message it read first.
 */
async function _askOffline(turnText: string): Promise<{
  routerMessage: string | undefined;
  matchedQuestion: string | undefined;
  modelText: string;
  systemText: string;
}> {
  const { llm, requests } = createLlm([
    '{"action":"run_query","args":{"sql":"SELECT 1 FROM \\"t0\\"","summary":"Deaths."}}',
    '{"action":"reply","text":"Done."}',
  ]);
  vi.mocked(classifyOfflineMessage).mockClear();
  vi.mocked(findQuestionValues).mockClear();
  const agent = createOfflineDataAgent({
    datasets: [US],
    host: createHost(),
    llm,
    models: { answer: "answer-model", router: "router-model" },
    contextWindow: 8192,
    today: "2026-11-11",
  });

  await agent.ask({ message: turnText });

  const userMessage = requests[0]?.messages.find(propEq("role", "user"));
  const systemMessage = requests[0]?.messages.find(propEq("role", "system"));
  return {
    routerMessage: vi.mocked(classifyOfflineMessage).mock.calls[0]?.[1].message,
    matchedQuestion: vi.mocked(findQuestionValues).mock.calls[0]?.[1].question,
    modelText: userMessage?.content ?? "",
    systemText: systemMessage?.content ?? "",
  };
}

describe("offline dashboard requests", () => {
  it("routes an add-to-dashboard request to data by rules", () => {
    expect(
      routeOfflineMessageByRules({
        message: "Add a heading to the Budget dashboard",
        datasetNames: [],
      }),
    ).toBe("data");
    expect(
      routeOfflineMessageByRules({
        message: "how do I make a dashboard?",
        datasetNames: [],
      }),
    ).toBe("chat");
  });

  it("sends no dashboard text with a plain question", async () => {
    const asked = await _askOffline("how many deaths in total?");

    expect(asked.systemText).not.toContain("DASHBOARDS");
    expect(asked.systemText).not.toContain("<current_page>");
  });

  it("sends no dashboard text with a plain question on a Data Explorer page", async () => {
    const asked = await _askOffline(
      buildTurnTexts([
        { message: "how many deaths in total?", page: EXPLORER_PAGE },
      ])[0]!,
    );

    expect(asked.systemText).not.toContain("DASHBOARDS");
    expect(asked.systemText).not.toContain("CONTEXT");
    expect(asked.systemText).not.toContain("add_dashboard_block");
    expect(asked.modelText.startsWith("<current_page>")).toBe(true);
  });

  it.each([
    ["on a dashboard page", { page: DASHBOARD_PAGE }],
    [
      "when a dashboard is mentioned",
      { page: EXPLORER_PAGE, mentioned: [DASHBOARD] },
    ],
    [
      "when a chart from a dashboard is attached",
      { page: EXPLORER_PAGE, attached: [DASHBOARD_TILE] },
    ],
    [
      "when the turn has a dashboard card line",
      { page: EXPLORER_PAGE, cardLines: [CANCELLED_CARD_LINE] },
    ],
  ])("sends the dashboard text %s", async (_name, turn) => {
    const asked = await _askOffline(
      buildTurnTexts([{ message: "how many deaths in total?", ...turn }])[0]!,
    );

    expect(asked.systemText).toContain("DASHBOARDS");
    expect(asked.systemText).toContain("<current_page>");
  });

  it("sends the dashboard text when the message names a dashboard", async () => {
    const asked = await _askOffline("Add a heading to the Budget dashboard");

    expect(asked.systemText).toContain("DASHBOARDS");
  });

  it("routes and matches values on the message, keeping the blocks", async () => {
    const asked = await _askOffline(
      "<current_page>Page: Map\nTitle: Ohio cases</current_page>\n\nhow many deaths in total?",
    );

    expect(asked.routerMessage).toBe("how many deaths in total?");
    expect(asked.matchedQuestion).toBe("how many deaths in total?");
    expect(asked.modelText.startsWith("<current_page>")).toBe(true);
    expect(asked.modelText).toContain("how many deaths in total?");
  });

  it("classifies EN/ES dashboard edits without bypassing grounding for job title or data columns", () => {
    const editRequests = [
      "Call it Applications",
      "Name this dashboard",
      "Name it Q3",
      "Nombra este tablero",
      "Cambia el nombre a Solicitudes",
      "Ponle de titulo Solicitudes Fundacion Oli",
      "Insert a heading at the top of the dashboard",
      "Pin this chart to the dashboard",
      "Show these dashboard charts in two columns",
      "Mostrar estos gráficos del tablero en dos columnas",
      "Put it in two columns",
      "Place charts side by side",
      "Add a note inside a card",
      "Ponlo en dos columnas",
      "Agrega una nota dentro de la tarjeta",
    ];
    editRequests.forEach((prompt) => {
      expect(isDashboardEditRequest(prompt), prompt).toBe(true);
    });

    const dataQuestions = [
      "How many customers have a missing PIN?",
      "Cuántos clientes tienen un PIN faltante?",
      "How many employees per job title?",
      "Show the data columns in this dataset",
      "List column names by department",
      "How many rows have nulls in these two columns?",
      "Show null counts in these two columns",
      "Compara estas dos columnas",
      "Cuántos nulos hay en dos columnas",
    ];
    dataQuestions.forEach((prompt) => {
      expect(isDashboardEditRequest(prompt), prompt).toBe(false);
    });
  });

  it("lets offline dashboard edit turns clarify without a router LLM call and requires queries for job title", async () => {
    const complete = vi.fn().mockResolvedValue({
      text: JSON.stringify({
        action: "reply",
        text: "What would you like to name this dashboard?",
      }),
    });
    const agent = createOfflineDataAgent({
      datasets: [],
      host: {
        showQuery: vi.fn(),
        readColumnValues: vi.fn().mockResolvedValue([]),
        askUser: vi.fn(),
        approveValuesForModel: vi.fn().mockResolvedValue(true),
      },
      llm: { complete },
      models: { answer: "local-answer", router: "local-router" },
      contextWindow: 8192,
      today: "2026-12-21",
    });

    const editMessage = buildTurnTexts([
      { message: "Name this dashboard", page: DASHBOARD_PAGE },
    ])[0]!;
    await agent.ask({ message: editMessage });

    expect(complete).toHaveBeenCalledTimes(1);
    expect(complete.mock.calls[0]?.[0]?.modelId).toBe("local-answer");
    expect(JSON.stringify(complete.mock.calls[0]?.[0]?.jsonSchema)).toContain(
      '"reply"',
    );

    complete.mockClear();
    complete.mockResolvedValueOnce({
      text: JSON.stringify({
        action: "call",
        name: "run_query",
        arguments: { sql: "SELECT 1", summary: "Count" },
      }),
    });
    const dataMessage = buildTurnTexts([
      { message: "How many employees per job title?", page: DASHBOARD_PAGE },
    ])[0]!;
    await agent.ask({ message: dataMessage }).catch(() => {});
    const answerCall = complete.mock.calls.find((call) => {
      return call[0]?.modelId === "local-answer";
    });
    expect(JSON.stringify(answerCall?.[0]?.jsonSchema)).not.toContain(
      '"reply"',
    );

    // Resumed chat: multi-paragraph recap + rename must not relax grounding.
    for (const latest of [
      "How many employees per job title?",
      "Show null counts in these two columns",
      "Cuántos nulos hay en dos columnas",
      "Line one of query.\n\nCount rows by region.",
    ]) {
      complete.mockClear();
      vi.mocked(findQuestionValues).mockClear();
      complete.mockResolvedValueOnce({
        text: JSON.stringify({
          action: "call",
          name: "run_query",
          arguments: { sql: "SELECT 1", summary: "Count" },
        }),
      });
      const resumed = buildTurnTexts([
        {
          message: `Earlier in this conversation:\nAssistant: Paragraph one.\n\nParagraph two.\nUser: Name this dashboard\nAssistant: Renamed.\n\n${latest}`,
          page: DASHBOARD_PAGE,
        },
      ])[0]!;
      await agent
        .ask({ message: resumed, askOptions: { latestUserText: latest } })
        .catch(() => {});
      const resumedAnswerCall = complete.mock.calls.find((call) => {
        return call[0]?.modelId === "local-answer";
      });
      expect(
        JSON.stringify(resumedAnswerCall?.[0]?.jsonSchema),
        latest,
      ).not.toContain('"reply"');
      expect(vi.mocked(findQuestionValues).mock.calls[0]?.[1].question).toBe(
        latest,
      );
    }
  });

  it.each([
    ['Rename this dashboard to "Map of cases"', true],
    ["Add a heading above the map", true],
    ["Add the Origins map to this dashboard", false],
  ])("for %j, offers the dashboard tools: %s", async (message, isOffered) => {
    const { llm, requests } = createLlm(['{"action":"reply","text":"Done."}']);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host: createHost({
        addDashboardBlock: vi.fn(),
        renameDashboard: vi.fn(),
      }),
      llm,
      models: { answer: "answer-model" },
      contextWindow: 8192,
      today: "2026-12-21",
      workspaceSlug: "acme",
    });

    await agent.ask({
      message: buildTurnTexts([{ message, page: DASHBOARD_PAGE }])[0]!,
      askOptions: { latestUserText: message },
    });

    const schema = JSON.stringify(requests[0]?.jsonSchema);
    expect(schema.includes('"rename_dashboard"')).toBe(isOffered);
    expect(schema.includes('"add_dashboard_block"')).toBe(isOffered);
    expect(schema).not.toContain("mapId");
  });
});
