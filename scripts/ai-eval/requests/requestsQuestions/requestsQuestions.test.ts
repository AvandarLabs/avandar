import { describe, expect, it } from "vitest";
import { REQUESTS_QUESTIONS } from "./requestsQuestions";
import type { Verdict } from "../../grading/ResultMatchers";
import type { EvalQueryResult } from "../../runtime/EvalDatabase";

function _createCounts(
  rows: ReadonlyArray<readonly [string, number]>,
): EvalQueryResult {
  return {
    columns: [
      { name: "name", type: "VARCHAR" },
      { name: "total", type: "BIGINT" },
    ],
    rows,
  };
}

const TRUTH = {
  pending: _createCounts([
    ["Nerea", 10],
    ["Salma", 9],
  ]),
  region: _createCounts([["Costa Clara", 12]]),
  province: _createCounts([["Monte Cedro", 7]]),
  district: _createCounts([["El Molino", 5]]),
};

const PENDING_REPLY =
  "Nerea has the most. I counted En revisión, Recibida, Requiere información.";

function _grade(options: {
  questionId: string;
  top: readonly [string, number];
  replyText: string;
}): Verdict {
  const question = REQUESTS_QUESTIONS.find(({ id }) => {
    return id === options.questionId;
  })!;
  return question.grade({
    result: _createCounts([options.top, ["Someone", 1]]),
    truth: TRUTH,
    replyText: options.replyText,
  });
}

describe("the pending question's grader", () => {
  it("passes the right person, count, and statuses", () => {
    const verdict = _grade({
      questionId: "W01",
      top: ["Nerea", 10],
      replyText: PENDING_REPLY,
    });

    expect(verdict.pass).toBe(true);
  });

  it.each([
    ["another person", ["Salma", 9], PENDING_REPLY],
    ["another count", ["Nerea", 6], PENDING_REPLY],
    ["a status left out", ["Nerea", 10], "I counted En revisión, Recibida."],
  ] as const)("fails %s", (_case, top, replyText) => {
    expect(_grade({ questionId: "W01", top, replyText }).pass).toBe(false);
  });
});

describe("the collection points question's grader", () => {
  it.each([
    ["region", ["Costa Clara", 12], "Por región, Costa Clara."],
    ["province", ["Monte Cedro", 7], "La provincia con más es Monte Cedro."],
    ["district", ["El Molino", 5], "By district, El Molino has the most."],
  ] as const)("passes the right %s when named", (_level, top, replyText) => {
    expect(_grade({ questionId: "W02", top, replyText }).pass).toBe(true);
  });

  it.each([
    ["a level the reply does not name", ["Costa Clara", 12], "Costa Clara."],
    ["the wrong level's name", ["Costa Clara", 12], "Por provincia."],
    ["the wrong place", ["Sierra Honda", 42], "Por región."],
  ] as const)("fails %s", (_case, top, replyText) => {
    expect(_grade({ questionId: "W02", top, replyText }).pass).toBe(false);
  });
});
