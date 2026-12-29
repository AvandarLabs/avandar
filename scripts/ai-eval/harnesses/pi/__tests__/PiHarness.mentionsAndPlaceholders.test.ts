import { prop } from "@avandar/utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MENTION_QUESTIONS } from "../../../covid/covidMentionQuestions";
import { createPiConversation } from "../PiHarness";
import {
  askMentionQuestionsInOrder,
  blockOf,
  createFailingAgent,
  createMentionQuestion,
  createPlaceholderAgent,
  createRecordingAgent,
  mentionQuestionById,
  pageQuestionById,
  QUESTION,
} from "./PiHarness.fixtures";
import type { EvalDatabase } from "../../../runtime/EvalDatabase";

const { runEvalSqlMock } = vi.hoisted(() => {
  return { runEvalSqlMock: vi.fn() };
});

vi.mock("../../../runtime/runEvalSql", () => {
  return { runEvalSql: runEvalSqlMock };
});

afterEach(() => {
  vi.clearAllMocks();
});

const UUID_PATTERN =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;

async function _askAll(ids: readonly string[]): Promise<string[]> {
  const asked: string[] = [];
  runEvalSqlMock.mockResolvedValue({
    kind: "rows",
    result: { columns: [], rows: [] },
  });
  const conversation = createPiConversation({
    database: {} as EvalDatabase,
    createAgent: () => {
      return createRecordingAgent(asked);
    },
  });
  await askMentionQuestionsInOrder(conversation, ids);
  return asked;
}

describe("createPiConversation", () => {
  it("grades a failed model call as a miss instead of rejecting", async () => {
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: createFailingAgent,
    });

    const answer = await conversation.ask(QUESTION);

    expect(answer.finalSql).toBeUndefined();
    expect(answer.result).toBeUndefined();
    expect(answer).toMatchObject({
      error: "429 Too Many Requests",
      assistantText: "",
      clarifications: [],
      valuesSentToModel: [],
      usage: {
        calls: 1,
        promptTokens: 130,
        cachedPromptTokens: 30,
        completionTokens: 20,
        reasoningTokens: 5,
        cost: 0.01,
      },
    });
    expect(answer.latencyMs).toBeGreaterThanOrEqual(0);
  });
});

describe("createPiConversation page placeholders", () => {
  it("hides P07's personal filter value and restores it to run", async () => {
    runEvalSqlMock.mockResolvedValue({
      kind: "rows",
      result: { columns: [{ name: "x", type: "varchar" }], rows: [["Kings"]] },
    });
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: (host) => {
        return createPlaceholderAgent(host, asked);
      },
    });

    await conversation.ask(pageQuestionById("P07"));

    expect(asked[0]).toContain(`"Admin2" = '<value 1>'`);
    expect(asked[0]).toContain(`"Province_State" = 'New York'`);
    expect(asked[0]).not.toContain("Kings");
    expect(runEvalSqlMock).toHaveBeenNthCalledWith(
      1,
      expect.anything(),
      `SELECT 1 FROM t WHERE "Admin2" = 'Kings'`,
    );
    expect(runEvalSqlMock).toHaveBeenNthCalledWith(
      2,
      expect.anything(),
      `SELECT DISTINCT "Admin2" FROM t WHERE "Admin2" = 'Kings'`,
    );
  });
});

describe("createPiConversation mentions", () => {
  it("sends attached and mentioned blocks and named mentions", async () => {
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: () => {
        return createRecordingAgent(asked);
      },
    });

    await conversation.ask(createMentionQuestion({}));

    expect(asked[0]).toContain("<attached>");
    expect(asked[0]).toContain("COVID 2022");
    expect(asked[0]).toContain("<mentioned>");
    expect(asked[0]).toContain('Totals for @"US deaths"');
    expect(asked[0]).not.toContain("@{");
  });

  it("sends the unchanged line for a repeated attached block", async () => {
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: () => {
        return createRecordingAgent(asked);
      },
    });

    await conversation.ask(createMentionQuestion({ mentions: [] }));
    await conversation.ask(
      createMentionQuestion({ mentions: [], prompt: "and last year?" }),
    );

    expect(asked[1]).toContain(
      "<attached>Unchanged since the last message.</attached>",
    );
    expect(asked[1]).not.toContain("Deaths by month");
  });

  it("clears the attached block once a question attaches nothing", async () => {
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: () => {
        return createRecordingAgent(asked);
      },
    });

    await conversation.ask(createMentionQuestion({ mentions: [] }));
    await conversation.ask({ ...QUESTION, prompt: "next" });

    expect(asked[1]).toContain("Nothing is attached any more.");
  });

  it("names a mention it was not given as unavailable", async () => {
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: () => {
        return createRecordingAgent(asked);
      },
    });

    await conversation.ask(
      createMentionQuestion({ attached: [], mentions: [] }),
    );

    expect(asked[0]).toContain('Totals for @"an unavailable dataset"');
  });
});

describe("the mention questions", () => {
  it.each(MENTION_QUESTIONS.map(prop("id")))(
    "%s sends no token and no gadget id",
    async (id) => {
      const asked = await _askAll(id === "M03b" ? ["M03", id] : [id]);

      expect(asked.join("\n")).not.toContain("@{");
      expect(asked.join("\n")).not.toMatch(UUID_PATTERN);
    },
  );

  it("M01 names the US deaths dataset in the mentioned block", async () => {
    const [text = ""] = await _askAll(["M01"]);

    expect(blockOf(text, "mentioned")).toContain('"long-us-deaths.csv"');
  });

  it("M02 shows the mentioned tile's SQL in the mentioned block", async () => {
    const [text = ""] = await _askAll(["M02"]);

    expect(blockOf(text, "mentioned")).toContain("daily_new_deaths");
  });

  it("M02 keeps the page's cases tile out of the mentioned block", async () => {
    const [text = ""] = await _askAll(["M02"]);

    expect(blockOf(text, "mentioned")).not.toContain("daily_new_cases");
    expect(blockOf(text, "current_page")).toContain("daily_new_cases");
  });

  it("M03 sends the attached block", async () => {
    const [text = ""] = await _askAll(["M03"]);

    expect(blockOf(text, "attached")).toContain("Mortality");
  });

  it("M03b sends the unchanged line after M03", async () => {
    const asked = await _askAll(["M03", "M03b"]);

    expect(asked[1]).toContain(
      "<attached>Unchanged since the last message.</attached>",
    );
  });

  it("M04 names both datasets in the mentioned block", async () => {
    const [text = ""] = await _askAll(["M04"]);

    expect(blockOf(text, "mentioned")).toContain('"long-us-deaths.csv"');
    expect(blockOf(text, "mentioned")).toContain(
      '"long-us-confirmed-cases.csv"',
    );
  });

  it("M05 names the mention as an unavailable dashboard", async () => {
    const [text = ""] = await _askAll(["M05"]);

    expect(text).toContain("an unavailable dashboard");
  });

  it("M06 hides the county behind a placeholder", async () => {
    const [text = ""] = await _askAll(["M06"]);

    expect(text).toContain("'<value 1>'");
    expect(text).not.toContain("Kings");
  });
});

describe("createPiConversation mention placeholders", () => {
  it("restores M06's county placeholder before its SQL runs", async () => {
    runEvalSqlMock.mockResolvedValue({
      kind: "rows",
      result: { columns: [{ name: "x", type: "varchar" }], rows: [["Kings"]] },
    });
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: (host) => {
        return createPlaceholderAgent(host, []);
      },
    });

    await conversation.ask(mentionQuestionById("M06"));

    expect(runEvalSqlMock).toHaveBeenNthCalledWith(
      1,
      expect.anything(),
      `SELECT 1 FROM t WHERE "Admin2" = 'Kings'`,
    );
  });
});

describe("createPiConversation on a device conversation", () => {
  it("M06 keeps the county's real value instead of a placeholder", async () => {
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      privacy: "device",
      createAgent: () => {
        return createRecordingAgent(asked);
      },
    });

    await conversation.ask(mentionQuestionById("M06"));

    expect(asked[0]).toContain("Kings");
    expect(asked[0]).not.toContain("<value 1>");
  });
});
