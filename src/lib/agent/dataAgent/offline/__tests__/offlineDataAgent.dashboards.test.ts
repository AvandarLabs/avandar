import { createHash } from "node:crypto";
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
import { buildOfflineDataAgentSystemPrompt } from "@/lib/agent/dataAgent/offline/buildOfflineDataAgentSystemPrompt/buildOfflineDataAgentSystemPrompt";
import {
  classifyOfflineMessage,
  isDashboardEditRequest,
  routeOfflineMessageByRules,
} from "@/lib/agent/dataAgent/offline/classifyOfflineMessage/classifyOfflineMessage";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import { findQuestionValues } from "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues";

// Wrap the router and value matcher so a test can read what they were given.
// Each still runs its real implementation.
vi.mock(
  "@/lib/agent/dataAgent/offline/classifyOfflineMessage/classifyOfflineMessage",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/lib/agent/dataAgent/offline/classifyOfflineMessage/classifyOfflineMessage")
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

  await agent.ask(turnText);

  const userMessage = requests[0]?.messages.find((message) => {
    return message.role === "user";
  });
  const systemMessage = requests[0]?.messages.find((message) => {
    return message.role === "system";
  });
  return {
    routerMessage: vi.mocked(classifyOfflineMessage).mock.calls[0]?.[1].message,
    matchedQuestion: vi.mocked(findQuestionValues).mock.calls[0]?.[1].question,
    modelText: userMessage?.content ?? "",
    systemText: systemMessage?.content ?? "",
  };
}

/**
 * SHA-256 of the offline prompt for a plain question with no datasets, as
 * `origin/demo/measles` builds it. A plain question must keep it, since a
 * small model reads a longer prompt less well.
 */
const PLAIN_SQL_PROMPT_SHA256 =
  "249e1098f621a8aa52c2309d7350c699279542e58276457ce68d27661dac0069";
const PLAIN_PLAN_PROMPT_SHA256 =
  "fbf6f7a6eb62bc1593b6dba40ce977b21c83c6f613b4294a5d9442e5df617880";

function _sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

describe("offline dashboard requests", () => {
  it("runs SQL for a latest null-count question after a schema recap", async () => {
    const sql = 'SELECT COUNT(*) FROM "t0" WHERE "cases" IS NULL';
    const { llm } = createLlm([
      JSON.stringify({ action: "reply", text: "The columns are state, date, and cases." }),
      JSON.stringify({ action: "run_query", args: { sql, summary: "Null count." } }),
      JSON.stringify({ action: "reply", text: "Null count." }),
    ]);
    const events: string[] = [];
    const host = createHost({ showQuery: vi.fn().mockImplementation(async () => {
      events.push("query");
      return { kind: "rows", columns: [{ name: "count" }], rowCount: 1 };
    }) });
    const agent = createOfflineDataAgent({ datasets: [US], host, llm, models: { answer: "answer", router: "router" }, contextWindow: 8192, today: "2026-12-21" });
    const first = await agent.ask("List the columns");
    expect(first.text).toContain("columns");
    expect(host.showQuery).not.toHaveBeenCalled();
    const second = await agent.ask("Earlier in this conversation:\nUser: List the columns\nAssistant: The columns are state, date, and cases.\n\nShow null counts in these two columns", { latestQuestion: "Show null counts in these two columns" });
    events.push("reply");
    expect(host.showQuery).toHaveBeenCalledWith(expect.objectContaining({ sql: expect.stringContaining('COUNT(*)') }));
    expect(second.text).toBe("Null count.");
    expect(events).toEqual(["query", "reply"]);
  });
  it.each([
    ["How many customers have a missing PIN?", false],
    ["Cuántos clientes tienen un PIN faltante?", false],
    ["Show these dashboard charts in two columns", true],
    ["Mostrar estos gráficos del tablero en dos columnas", true],
    ["Insert a heading at the top of the dashboard", true],
    ["Pin this chart to the dashboard", true],
  ])("enforces query or reply permission for %s", async (message, edit) => {
    const { llm, requests } = createLlm(edit
      ? [JSON.stringify({ action: "reply", text: "I can place them above or below." })]
      : [JSON.stringify({ action: "run_query", args: { sql: 'SELECT COUNT(*) FROM "t0"', summary: "Count." } }), JSON.stringify({ action: "reply", text: "Count." })]);
    const host = createHost();
    const answer = llm.complete;
    llm.complete = (request) => request.modelId === "router" ? Promise.resolve({ text: '{"route":"data"}' }) : answer(request);
    const agent = createOfflineDataAgent({ datasets: [US], host, llm, models: { answer: "answer", router: "router" }, contextWindow: 8192, today: "2026-12-21" });
    const text = buildTurnTexts([{ message, page: DASHBOARD_PAGE }])[0]!;
    const reply = await agent.ask(text, { latestQuestion: message });
    expect(JSON.stringify(requests.find((request) => request.modelId === "answer")?.jsonSchema).includes('"reply"')).toBe(edit);
    if (edit) {
      expect(host.showQuery).not.toHaveBeenCalled();
      expect(reply.text).toBe("I can place them above or below.");
    } else {
      expect(host.showQuery).toHaveBeenCalledOnce();
      expect(reply.text).toBe("Count.");
    }
  });

  it("routes an add-to-dashboard request to data by rules", () => {
    expect(
      routeOfflineMessageByRules("Add a heading to the Budget dashboard", []),
    ).toBe("data");
    expect(routeOfflineMessageByRules("how do I make a dashboard?", [])).toBe(
      "chat",
    );
  });

  it("tells the offline model about blocks and the dashboard tool when asked to", () => {
    const prompt = buildOfflineDataAgentSystemPrompt({
      datasets: [],
      profiles: [],
      today: "2026-11-11",
      hasDashboardContext: true,
    });
    const planPrompt = buildOfflineDataAgentSystemPrompt({
      datasets: [],
      profiles: [],
      today: "2026-11-11",
      queryStyle: "plan",
      hasDashboardContext: true,
    });

    expect(prompt).toContain("add_dashboard_block");
    expect(prompt).toContain("<current_page>");
    expect(planPrompt).toContain("add_dashboard_block");
    expect(planPrompt).toContain("<current_page>");
  });

  it("keeps the dashboard text out of the prompt for a plain question", () => {
    const prompt = buildOfflineDataAgentSystemPrompt({
      datasets: [],
      profiles: [],
      today: "2026-11-11",
    });
    const planPrompt = buildOfflineDataAgentSystemPrompt({
      datasets: [],
      profiles: [],
      today: "2026-11-11",
      queryStyle: "plan",
    });

    [prompt, planPrompt].forEach((text) => {
      expect(text).not.toContain("add_dashboard_block");
      expect(text).not.toContain("<current_page>");
      expect(text).not.toContain("DASHBOARDS");
    });
    expect(prompt).toContain(
      "Never answer a data question without calling run_query. Never ask",
    );
  });

  it("builds the same prompt for a plain question as before dashboards", () => {
    const prompt = buildOfflineDataAgentSystemPrompt({
      datasets: [],
      profiles: [],
      today: "2026-11-11",
    });
    const planPrompt = buildOfflineDataAgentSystemPrompt({
      datasets: [],
      profiles: [],
      today: "2026-11-11",
      queryStyle: "plan",
    });

    expect(_sha256(prompt)).toBe(PLAIN_SQL_PROMPT_SHA256);
    expect(_sha256(planPrompt)).toBe(PLAIN_PLAN_PROMPT_SHA256);
  });

  it("names the dashboard tools in the never-answer rule once they apply", () => {
    const prompt = buildOfflineDataAgentSystemPrompt({
      datasets: [],
      profiles: [],
      today: "2026-11-11",
      hasDashboardContext: true,
    });

    expect(prompt).toContain(
      "Never answer a data question without calling run_query, or add_dashboard_block / rename_dashboard when the user asks to edit a dashboard. Never ask",
    );
    expect(prompt).toContain("rename_dashboard");
    expect(prompt).toContain("block.position");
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

    const editMsg = buildTurnTexts([
      { message: "Name this dashboard", page: DASHBOARD_PAGE },
    ])[0]!;
    await agent.ask(editMsg);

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
    const dataMsg = buildTurnTexts([
      { message: "How many employees per job title?", page: DASHBOARD_PAGE },
    ])[0]!;
    await agent.ask(dataMsg).catch(() => {});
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
      await agent.ask(resumed, { latestQuestion: latest }).catch(() => {});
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
});
