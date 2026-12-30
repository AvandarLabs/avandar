import { describe, expect, it } from "vitest";
import { summarizeEvalRun } from "./summarizeEvalRun";
import type { GradedAnswer } from "./gradeEvalAnswer";

function _createGradedAnswer({
  id,
  isRepeat,
  sharingPrompts,
}: {
  id: string;
  isRepeat?: boolean;
  sharingPrompts?: number;
}): GradedAnswer {
  return {
    id,
    category: "try_again",
    prompt: "p",
    pass: true,
    detail: "",
    questionsAsked: 0,
    isNeedlessQuestion: false,
    isMissedQuestion: false,
    ...(isRepeat === undefined ? {} : { isRepeat }),
    answer: {
      assistantText: "",
      clarifications: [],
      consentPrompts: 0,
      sharingPrompts,
      valuesSentToModel: [],
      toolNames: [],
      usage: {
        calls: 1,
        promptTokens: 0,
        cachedPromptTokens: 0,
        completionTokens: 0,
        reasoningTokens: 0,
        cost: 0,
      },
      latencyMs: 0,
    },
  };
}

describe("summarizeEvalRun", () => {
  it("counts the Try again answers that repeated their first attempt", () => {
    const summary = summarizeEvalRun("run", [
      _createGradedAnswer({ id: "T01", isRepeat: true }),
      _createGradedAnswer({ id: "T02", isRepeat: false }),
      _createGradedAnswer({ id: "B01" }),
    ]);

    expect(summary.repeatCount).toBe(1);
  });

  it("adds up how often users were asked to share labels", () => {
    const summary = summarizeEvalRun("run", [
      _createGradedAnswer({ id: "W01", sharingPrompts: 1 }),
      _createGradedAnswer({ id: "W02", sharingPrompts: 2 }),
      _createGradedAnswer({ id: "B01" }),
    ]);

    expect(summary.sharingPrompts).toBe(3);
  });
});
