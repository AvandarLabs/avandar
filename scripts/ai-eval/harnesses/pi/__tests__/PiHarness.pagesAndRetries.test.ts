import { afterEach, describe, expect, it, vi } from "vitest";
import { TRY_AGAIN_LINE } from "$/agent/pageContext/buildAgentTurnText";
import { createPiConversation } from "../PiHarness";
import {
  createFailingFirstAttemptAgent,
  createQueryingAgent,
  createRecordingAgent,
  createTwoAttemptAgent,
  pageQuestionById,
  QUESTION,
  TRY_AGAIN_QUESTION,
} from "./PiHarness.fixtures";
import type { EvalDatabase } from "../../../runtime/EvalDatabase";
import type { DataAgentUserAnswer } from "@/lib/agent/dataAgent/DataAgentHost";

const { runEvalSqlMock } = vi.hoisted(() => {
  return { runEvalSqlMock: vi.fn() };
});

vi.mock("../../../runtime/runEvalSql", () => {
  return { runEvalSql: runEvalSqlMock };
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("createPiConversation with a default page", () => {
  it("sends a plain question no page block when no default page is set", async () => {
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: () => {
        return createRecordingAgent(asked);
      },
    });

    await conversation.ask(QUESTION);

    expect(asked[0]).toBe("How many cases?");
  });

  it("sends a plain question the Data Explorer page block", async () => {
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      defaultPage: "data-explorer",
      createAgent: () => {
        return createRecordingAgent(asked);
      },
    });

    await conversation.ask(QUESTION);

    expect(asked[0]).toBe(
      "<current_page>\nPage: Data Explorer\n</current_page>\n\nHow many cases?",
    );
  });

  it("keeps a page question's own page instead of the default", async () => {
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      defaultPage: "data-explorer",
      createAgent: () => {
        return createRecordingAgent(asked);
      },
    });

    await conversation.ask(pageQuestionById("P05"));

    expect(asked[0]).toContain("Page: Map");
    expect(asked[0]).not.toContain("Data Explorer");
  });

  it("shows a follow-up the query and columns the last answer left on screen", async () => {
    runEvalSqlMock.mockResolvedValue({
      kind: "rows",
      result: { columns: [{ name: "cases", type: "BIGINT" }], rows: [[42]] },
    });
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      defaultPage: "data-explorer",
      createAgent: (host) => {
        return createQueryingAgent(host, asked, "SELECT 42 AS cases");
      },
    });

    await conversation.ask(QUESTION);
    await conversation.ask({ ...QUESTION, prompt: "and by month?" });

    expect(asked[1]).toContain("Query on screen: SELECT 42 AS cases");
    expect(asked[1]).toContain("Result columns: cases bigint");
  });

  it("sends the unchanged line when the page did not change", async () => {
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      defaultPage: "data-explorer",
      createAgent: () => {
        return createRecordingAgent(asked);
      },
    });

    await conversation.ask(QUESTION);
    await conversation.ask({ ...QUESTION, prompt: "and last year?" });

    expect(asked[1]).toBe(
      "<current_page>Unchanged since the last message.</current_page>\n\nand last year?",
    );
  });

  it("sends a device conversation no page block while the Data Explorer shows nothing", async () => {
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      privacy: "device",
      defaultPage: "data-explorer",
      createAgent: () => {
        return createRecordingAgent(asked);
      },
    });

    await conversation.ask(QUESTION);
    await conversation.ask({ ...QUESTION, prompt: "and last year?" });

    expect(asked).toEqual(["How many cases?", "and last year?"]);
  });

  it("sends a device follow-up the query its last answer left on screen", async () => {
    runEvalSqlMock.mockResolvedValue({
      kind: "rows",
      result: { columns: [{ name: "cases", type: "BIGINT" }], rows: [[42]] },
    });
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      privacy: "device",
      defaultPage: "data-explorer",
      createAgent: (host) => {
        return createQueryingAgent(host, asked, "SELECT 42 AS cases");
      },
    });

    await conversation.ask(QUESTION);
    await conversation.ask({ ...QUESTION, prompt: "and by month?" });
    await conversation.ask({ ...QUESTION, prompt: "and by week?" });

    expect(asked[0]).toBe("How many cases?");
    expect(asked[1]).toContain("Query on screen: SELECT 42 AS cases");
    expect(asked[2]).toContain(
      "<current_page>Unchanged since the last message.</current_page>",
    );
  });
});

describe("createPiConversation with a Try again question", () => {
  it("asks twice on one conversation, the second time with the Try again line", async () => {
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: (host) => {
        return createTwoAttemptAgent(host, asked);
      },
    });

    await conversation.ask(TRY_AGAIN_QUESTION);

    expect(asked).toEqual([
      "How many cases?",
      `${TRY_AGAIN_LINE}\n\nHow many cases?`,
    ]);
  });

  it("sends a device conversation's Try again no line", async () => {
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      privacy: "device",
      createAgent: (host) => {
        return createTwoAttemptAgent(host, asked);
      },
    });

    await conversation.ask(TRY_AGAIN_QUESTION);

    expect(asked).toEqual(["How many cases?", "How many cases?"]);
  });

  it("sends no Try again line after a first attempt that failed", async () => {
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: (host) => {
        return createFailingFirstAttemptAgent(host, asked);
      },
    });

    await conversation.ask(TRY_AGAIN_QUESTION);

    expect(asked).toEqual(["How many cases?", "How many cases?"]);
  });

  it("leaves the first attempt's first card on screen and answers the second's", async () => {
    const asked: string[] = [];
    const cardAnswers: DataAgentUserAnswer[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: (host) => {
        return createTwoAttemptAgent(host, asked, cardAnswers);
      },
    });

    await conversation.ask({
      ...TRY_AGAIN_QUESTION,
      tryAgain: { isFirstCardUnanswered: true },
    });

    expect(cardAnswers).toEqual([
      { kind: "deferred" },
      { kind: "picked", values: ["The US state"] },
    ]);
  });

  it("returns the second attempt, with the first kept beside it", async () => {
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: (host) => {
        return createTwoAttemptAgent(host, asked);
      },
    });

    const answer = await conversation.ask(TRY_AGAIN_QUESTION);

    expect(answer.assistantText).toBe("Second.");
    expect(answer.firstAttempt?.assistantText).toBe("First.");
    expect(answer.firstAttempt).not.toHaveProperty("result");
  });

  it("counts both attempts' model calls in the question's usage", async () => {
    const asked: string[] = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: (host) => {
        return createTwoAttemptAgent(host, asked);
      },
    });

    const answer = await conversation.ask(TRY_AGAIN_QUESTION);

    expect(answer.usage.calls).toBe(2);
    expect(answer.firstAttempt?.usage.calls).toBe(1);
  });
});
