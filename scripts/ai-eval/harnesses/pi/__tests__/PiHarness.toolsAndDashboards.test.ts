import { afterEach, describe, expect, it, vi } from "vitest";
import { ExplorerPluginResultStore } from "@/lib/plugins/ExplorerPluginResultStore/ExplorerPluginResultStore";
import { DASHBOARD_QUESTIONS } from "../../../covid/covidDashboardQuestions";
import { createPiConversation } from "../PiHarness";
import {
  createAddingAgent,
  createFailingAgent,
  createFitAgent,
  QUESTION,
} from "./PiHarness.fixtures";
import type { EvalQuestion } from "../../../EvalQuestion";
import type { EvalDatabase } from "../../../runtime/EvalDatabase";
import { propEq } from "@avandar/utils";

const { runEvalSqlMock } = vi.hoisted(() => {
  return { runEvalSqlMock: vi.fn() };
});

vi.mock("../../../runtime/runEvalSql", () => {
  return { runEvalSql: runEvalSqlMock };
});

afterEach(() => {
  vi.clearAllMocks();
});

const FIT_QUESTION: EvalQuestion = {
  id: "R01",
  category: "page_context",
  prompt: "Fit y on x for the result on screen.",
  clarification: "not_needed",
  truth: {},
  grade: () => {
    return { pass: false, detail: "unused" };
  },
  fitRegression: {
    rows: [{ x: 1, y: 3 }],
    columns: ["x", "y"],
    xColumn: "x",
    yColumn: "y",
    slope: 2,
  },
};

describe("createPiConversation with a fitRegression question", () => {
  it("shows the rows to the tool during ask, then clears them", async () => {
    const seenDuringAsk: Array<
      ReturnType<typeof ExplorerPluginResultStore.get>
    > = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: () => {
        return createFitAgent(seenDuringAsk);
      },
    });

    const answer = await conversation.ask(FIT_QUESTION);

    expect(seenDuringAsk).toEqual([
      {
        columns: [
          { name: "x", dataType: "double" },
          { name: "y", dataType: "double" },
        ],
        rows: [{ x: 1, y: 3 }],
      },
    ]);
    expect(ExplorerPluginResultStore.get()).toBeUndefined();
    expect(answer.toolNames).toEqual(["fitRegression"]);
  });

  it("records no tool names for a question that calls none", async () => {
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: createFailingAgent,
    });

    const answer = await conversation.ask(QUESTION);

    expect(answer.toolNames).toEqual([]);
  });
});

describe("createPiConversation store isolation", () => {
  it("does not clear rows a fit ask set when a non-fit ask finishes", async () => {
    ExplorerPluginResultStore.set({
      columns: [{ name: "x", dataType: "double" }],
      rows: [{ x: 1 }],
    });
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: createFailingAgent,
    });

    await conversation.ask(QUESTION);

    expect(ExplorerPluginResultStore.get()?.rows).toEqual([{ x: 1 }]);
    ExplorerPluginResultStore.clear();
  });

  it("does not write the store for a non-fit ask", async () => {
    const seenDuringAsk: Array<
      ReturnType<typeof ExplorerPluginResultStore.get>
    > = [];
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: () => {
        return createFitAgent(seenDuringAsk);
      },
    });

    await conversation.ask(QUESTION);

    expect(seenDuringAsk).toEqual([undefined]);
  });
});

describe("createPiConversation with dashboard questions", () => {
  const questionOf = (id: string): EvalQuestion => {
    return DASHBOARD_QUESTIONS.find(propEq("id", id))!;
  };

  it("records an editor write for the open dashboard", async () => {
    const question = questionOf("D02");
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: (host) => {
        return createAddingAgent(host, {
          dashboard: "current",
          block: { kind: "HeadingBlock", text: "Deaths in 2022" },
        });
      },
    });

    const answer = await conversation.ask(question);

    expect(answer.dashboardWrites).toEqual([
      {
        dashboardId: question.openEditorDashboardId,
        via: "editor",
        block: { kind: "HeadingBlock", text: "Deaths in 2022" },
      },
    ]);
  });

  it("picks the scripted dashboard on the card and runs the chart", async () => {
    runEvalSqlMock.mockResolvedValue({
      kind: "rows",
      result: { columns: [{ name: "value", type: "bigint" }], rows: [[1]] },
    });
    const question = questionOf("D09");
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: (host) => {
        return createAddingAgent(host, {
          dashboard: "COVID",
          block: {
            kind: "DataViz",
            prompt: "Deaths",
            sql: "SELECT 1",
            vizType: "line",
          },
        });
      },
    });

    const answer = await conversation.ask(question);

    expect(answer.dashboardWrites).toEqual([
      expect.objectContaining({
        dashboardId: question.card?.pickDashboardId,
        via: "card",
        result: { columns: [{ name: "value", type: "bigint" }], rows: [[1]] },
      }),
    ]);
  });

  it("writes nothing for a name no dashboard has", async () => {
    const conversation = createPiConversation({
      database: {} as EvalDatabase,
      createAgent: (host) => {
        return createAddingAgent(host, {
          dashboard: "Budget",
          block: { kind: "HeadingBlock", text: "Spending" },
        });
      },
    });

    const answer = await conversation.ask(questionOf("D08"));

    expect(answer.dashboardWrites).toEqual([]);
  });
});
