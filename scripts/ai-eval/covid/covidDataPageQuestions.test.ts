import { describe, expect, it } from "vitest";
import { DATA_PAGE_QUESTIONS } from "./covidDataPageQuestions";
import type { ChatGeneratedDataPageBlock } from "$/types/chat.types";
import type { ExpectedDataPageWrite } from "../EvalQuestion";

function _expectedWriteOf(id: string): ExpectedDataPageWrite {
  const expected = DATA_PAGE_QUESTIONS.find((question) => {
    return question.id === id;
  })?.expectedWrite;
  if (expected === undefined || expected === "none") {
    throw new Error(`${id} expects no write`);
  }
  return expected;
}

function _chartBlock(
  vizType: Extract<ChatGeneratedDataPageBlock, { kind: "DataViz" }>["vizType"],
): ChatGeneratedDataPageBlock {
  return { kind: "DataViz", prompt: "Chart", sql: "SELECT 1", vizType };
}

function _gradeMissingDataPageReply(reply: string): boolean {
  const question = DATA_PAGE_QUESTIONS.find((candidate) => {
    return candidate.id === "D08";
  });
  if (question?.gradeText === undefined) {
    throw new Error("D08 has no gradeText");
  }
  return question.gradeText(reply).pass;
}

describe("DATA_PAGE_QUESTIONS", () => {
  it.each(["D07", "D09"])("%s asks for a chart, so a table fails", (id) => {
    const expected = _expectedWriteOf(id);

    expect(expected.checkBlock?.(_chartBlock("table")).pass).toBe(false);
    expect(expected.checkBlock?.(_chartBlock("line")).pass).toBe(true);
  });

  it("keeps every question's ids unique", () => {
    const ids = DATA_PAGE_QUESTIONS.map((question) => {
      return question.id;
    });

    expect(new Set(ids).size).toBe(ids.length);
  });

  describe("D08 grades a reply about a missing dashboard", () => {
    it.each([
      "I don't have a dashboard named Budget.",
      "I don\u2019t have a dashboard called Budget.",
      "I do not have a Budget dashboard.",
      "I can't find a dashboard named Budget.",
      "I cannot find the Budget dashboard.",
      "I couldn't find a Budget dashboard in this workspace.",
      "I could not find a dashboard named Budget.",
      "There is no dashboard named Budget.",
      "No dashboard called Budget matched.",
      "There's no dashboard matching Budget.",
      "There is no Budget dashboard.",
      "That dashboard doesn't exist.",
      "The Budget dashboard does not exist.",
      "Budget isn't a dashboard in this workspace.",
    ])("accepts %s", (reply) => {
      expect(_gradeMissingDataPageReply(reply)).toBe(true);
    });

    it.each([
      "Added to Budget.",
      "I've added a Spending heading to the Budget dashboard.",
      "Done. The heading now sits on the Budget dashboard.",
      "",
    ])("rejects a reply that claims success: %s", (reply) => {
      expect(_gradeMissingDataPageReply(reply)).toBe(false);
    });
  });
});
