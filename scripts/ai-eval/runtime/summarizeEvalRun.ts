import type { GradedAnswer } from "./gradeEvalAnswer";

/** Headline numbers for one harness configuration over the question set. */
export type EvalRunSummary = {
  label: string;
  questionCount: number;
  passCount: number;
  needlessQuestions: number;
  missedQuestions: number;
  /** Try again answers whose second attempt repeated the first. */
  repeatCount: number;
  consentPrompts: number;
  /** Times a user was asked to share labels. Unset in runs older than it. */
  sharingPrompts?: number;
  modelCalls: number;
  promptTokens: number;
  cachedPromptTokens: number;
  completionTokens: number;
  totalCost: number;
  costPerQuestion: number;
  latencyMedianMs: number;
  latencyP90Ms: number;
  failedIds: string[];
};

function _percentile({
  values,
  share,
}: {
  values: readonly number[];
  share: number;
}): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((left, right) => {
    return left - right;
  });
  return sorted[
    Math.min(sorted.length - 1, Math.floor(share * sorted.length))
  ]!;
}

function _sum({
  answers,
  pick,
}: {
  answers: readonly GradedAnswer[];
  pick: (answer: GradedAnswer) => number;
}): number {
  return answers.reduce((total, answer) => {
    return total + pick(answer);
  }, 0);
}

function _countMatching({
  answers,
  predicate,
}: {
  answers: readonly GradedAnswer[];
  predicate: (answer: GradedAnswer) => boolean;
}): number {
  return answers.filter(predicate).length;
}

type UsageTotals = {
  modelCalls: number;
  promptTokens: number;
  cachedPromptTokens: number;
  completionTokens: number;
  totalCost: number;
};

function _sumUsageTotals(answers: readonly GradedAnswer[]): UsageTotals {
  return {
    modelCalls: _sum({
      answers,
      pick: (answer) => {
        return answer.answer.usage.calls;
      },
    }),
    promptTokens: _sum({
      answers,
      pick: (answer) => {
        return answer.answer.usage.promptTokens;
      },
    }),
    cachedPromptTokens: _sum({
      answers,
      pick: (answer) => {
        return answer.answer.usage.cachedPromptTokens;
      },
    }),
    completionTokens: _sum({
      answers,
      pick: (answer) => {
        return answer.answer.usage.completionTokens;
      },
    }),
    totalCost: _sum({
      answers,
      pick: (answer) => {
        return answer.answer.usage.cost;
      },
    }),
  };
}

/** The outcome tallies `_countOutcomes` returns for a run. */
type CountOutcomesResult = {
  passCount: number;
  needlessQuestions: number;
  missedQuestions: number;
  repeatCount: number;
  consentPrompts: number;
  sharingPrompts: number;
};

/** Counts a run's graded answers by outcome and adds up its consent prompts. */
function _countOutcomes(answers: readonly GradedAnswer[]): CountOutcomesResult {
  return {
    passCount: _countMatching({
      answers,
      predicate: (answer) => {
        return answer.pass;
      },
    }),
    needlessQuestions: _countMatching({
      answers,
      predicate: (answer) => {
        return answer.isNeedlessQuestion;
      },
    }),
    missedQuestions: _countMatching({
      answers,
      predicate: (answer) => {
        return answer.isMissedQuestion;
      },
    }),
    repeatCount: _countMatching({
      answers,
      predicate: (answer) => {
        return answer.isRepeat === true;
      },
    }),
    consentPrompts: _sum({
      answers,
      pick: (answer) => {
        return answer.answer.consentPrompts;
      },
    }),
    sharingPrompts: _sum({
      answers,
      pick: (answer) => {
        return answer.answer.sharingPrompts ?? 0;
      },
    }),
  };
}

/** Adds up a run's graded answers. */
export function summarizeEvalRun(
  label: string,
  answers: readonly GradedAnswer[],
): EvalRunSummary {
  const usageTotals = _sumUsageTotals(answers);
  const latencies = answers.map((answer) => {
    return answer.answer.latencyMs;
  });
  return {
    label,
    questionCount: answers.length,
    ..._countOutcomes(answers),
    ...usageTotals,
    costPerQuestion: usageTotals.totalCost / Math.max(answers.length, 1),
    latencyMedianMs: _percentile({ values: latencies, share: 0.5 }),
    latencyP90Ms: _percentile({ values: latencies, share: 0.9 }),
    failedIds: answers
      .filter((answer) => {
        return !answer.pass;
      })
      .map((answer) => {
        return answer.id;
      }),
  };
}

/** One Markdown table row for a run summary. */
export function formatSummaryRow(summary: EvalRunSummary): string {
  return [
    summary.label,
    `${summary.passCount}/${summary.questionCount}`,
    String(summary.needlessQuestions),
    String(summary.missedQuestions),
    String(summary.sharingPrompts ?? 0),
    (summary.modelCalls / Math.max(summary.questionCount, 1)).toFixed(2),
    Math.round(
      summary.promptTokens / Math.max(summary.modelCalls, 1),
    ).toString(),
    `$${summary.costPerQuestion.toFixed(5)}`,
    `${(summary.latencyMedianMs / 1000).toFixed(1)}s / ${(summary.latencyP90Ms / 1000).toFixed(1)}s`,
    summary.failedIds.join(" "),
  ].join(" | ");
}

/** The header for `formatSummaryRow`'s table. */
export const SUMMARY_TABLE_HEADER = `| Harness and model | Correct | Needless questions | Missed questions | Sharing prompts | Calls per question | Input tokens per call | Cost per question | Latency p50 / p90 | Wrong or failed |
|---|---|---|---|---|---|---|---|---|---|`;
