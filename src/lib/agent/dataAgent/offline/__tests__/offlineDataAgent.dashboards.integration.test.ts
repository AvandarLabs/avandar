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
 * SHA-256 of the offline prompt for a plain question with no datasets.
 * A plain question must keep this digest, since a small model reads a
 * longer prompt less well.
 */
const PLAIN_SQL_PROMPT_SHA256 =
  "249e1098f621a8aa52c2309d7350c699279542e58276457ce68d27661dac0069";
const PLAIN_PLAN_PROMPT_SHA256 =
  "fbf6f7a6eb62bc1593b6dba40ce977b21c83c6f613b4294a5d9442e5df617880";

function _sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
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

  it("names the dashboard tool in the never-answer rule once it applies", () => {
    const prompt = buildOfflineDataAgentSystemPrompt({
      datasets: [],
      profiles: [],
      today: "2026-11-11",
      hasDashboardContext: true,
    });

    expect(prompt).toContain(
      "Never answer a data question without calling run_query, or add_dashboard_block when the user asks to add something to a dashboard. Never ask",
    );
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

  it("adds concise offline map guidance and valid dataset links only when isMapRequest is true", () => {
    const sqlMapPrompt = buildOfflineDataAgentSystemPrompt({
      datasets: [US],
      profiles: [],
      today: "2026-11-11",
      isMapRequest: true,
      workspaceSlug: "acme",
    });
    const planMapPrompt = buildOfflineDataAgentSystemPrompt({
      datasets: [US],
      profiles: [],
      today: "2026-11-11",
      queryStyle: "plan",
      isMapRequest: true,
      workspaceSlug: "acme",
    });
    const noSlugPrompt = buildOfflineDataAgentSystemPrompt({
      datasets: [US],
      profiles: [],
      today: "2026-11-11",
      isMapRequest: true,
      workspaceSlug: "bad/slug",
    });

    [sqlMapPrompt, planMapPrompt].forEach((prompt) => {
      expect(prompt).toMatch(/reconnect/i);
      expect(prompt).toContain(`/acme/map?datasetId=${US.id}`);
      expect(prompt).not.toContain("add_dashboard_block");
    });
    expect(noSlugPrompt).toMatch(/reconnect/i);
    expect(noSlugPrompt).not.toContain("/map?datasetId=");
  });
});
