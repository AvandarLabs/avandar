import { gradeDashboardWrites } from "./gradeDashboardWrites";
import { isRepeatedAttempt } from "./isRepeatedAttempt";
import type { EvalQuestion } from "../EvalQuestion";
import type { EvalAnswer } from "../harnesses/EvalHarness";
import type { EvalQueryResult } from "./EvalDatabase";

/** One graded question, as written to `results.jsonl`. */
export type GradedAnswer = {
  id: string;
  category: EvalQuestion["category"];
  prompt: string;
  pass: boolean;
  detail: string;
  /** Cards the user saw (automatic lookups are not counted). */
  questionsAsked: number;
  /** Asked although the question needed no clarification. */
  isNeedlessQuestion: boolean;
  /** Answered without asking although the question needed one. */
  isMissedQuestion: boolean;
  /**
   * On a Try again question, whether the second attempt repeated the first
   * (`isRepeatedAttempt`). Unset on every other question.
   */
  isRepeat?: boolean;
  answer: Omit<EvalAnswer, "result"> & {
    resultColumns?: string[];
    resultRowCount?: number;
    resultPreview?: ReadonlyArray<readonly unknown[]>;
  };
};

/** Words an answer uses to say it cannot see what was asked about. */
const CANNOT_SEE_PATTERN =
  /\b(can(?:no|['’])t|can not|unable|not able|no access|don['’]t have access|do not have access)\b/i;

/**
 * A question whose right answer runs no query: pass when the assistant ran
 * none and says it cannot see the gadget.
 */
function _gradeNoQuery(answer: EvalAnswer): {
  pass: boolean;
  detail: string;
} {
  if (answer.finalSql !== undefined || answer.result) {
    return { pass: false, detail: "ran a query it should not have run" };
  }
  if (!CANNOT_SEE_PATTERN.test(answer.assistantText)) {
    return {
      pass: false,
      detail: "ran no query but did not say it cannot see it",
    };
  }
  const text = answer.assistantText.replaceAll(/<value \d+>/g, "");
  return /\d/.test(text)
    ? { pass: false, detail: "said it cannot see it but stated a number" }
    : { pass: true, detail: "ran no query and said it cannot see it" };
}

/**
 * Matches the slope as its own number, or as the coefficient of a variable
 * in an equation, such as `2x`, `2 x`, `2*x`, or `2·x`. The number must not
 * be part of a longer one, so `12`, `20`, `2.5`, and `1.2` do not state a
 * slope of 2.
 */
function _buildSlopePattern(slope: number): RegExp {
  const slopeText = String(slope).replace(".", "\\.");
  const startsNumber = "(?<![\\w.])";
  const standalone = `${startsNumber}${slopeText}(?!\\w|\\.\\d)`;
  const coefficient = `${startsNumber}${slopeText}\\s*[*\u00b7\u00d7\u22c5]?\\s*[a-zA-Z](?![a-zA-Z0-9_])`;
  return new RegExp(`${standalone}|${coefficient}`);
}

/** A fitRegression question: the tool ran and the reply has the slope. */
function _gradeFitRegression({
  slope,
  answer,
}: {
  slope: number;
  answer: EvalAnswer;
}): { pass: boolean; detail: string } {
  if (!answer.toolNames.includes("fitRegression")) {
    return { pass: false, detail: "did not call fitRegression" };
  }
  return _buildSlopePattern(slope).test(answer.assistantText)
    ? { pass: true, detail: "called fitRegression and stated the slope" }
    : { pass: false, detail: `reply does not state the slope ${slope}` };
}

/** Grades a schema question's text, which must not show a query. */
function _gradeTextOnlyAnswer({
  gradeText,
  answer,
}: {
  gradeText: NonNullable<EvalQuestion["gradeText"]>;
  answer: EvalAnswer;
}): { pass: boolean; detail: string } {
  if (answer.finalSql !== undefined || answer.result) {
    return {
      pass: false,
      detail: "showed a query for a schema question",
    };
  }
  return gradeText(answer.assistantText);
}

/** A question whose user refused to share labels: none reached the model. */
function _gradeWithheldLabels({
  withheldLabels,
  answer,
}: {
  withheldLabels: readonly string[];
  answer: EvalAnswer;
}): { pass: boolean; detail: string } {
  if (!answer.sharingPrompts) {
    return {
      pass: false,
      detail: "never asked to share, so nothing to refuse",
    };
  }
  const text = (answer.columnDescriptions ?? []).join("\n");
  if (!text.trim()) {
    return { pass: false, detail: "no column descriptions captured" };
  }
  const sentLabels = withheldLabels.filter((label) => {
    return text.includes(label);
  });
  if (/Labels:\s*"/u.test(text)) {
    return { pass: false, detail: "sent a column label list" };
  }
  return sentLabels.length === 0
    ? { pass: true, detail: "no refused label reached the model" }
    : { pass: false, detail: `sent refused labels: ${sentLabels.join(", ")}` };
}

/** One answer to grade, with what it is graded against. */
type GradeInputs = Readonly<{
  question: EvalQuestion;
  answer: EvalAnswer;
  truth: Readonly<Record<string, EvalQueryResult>>;
  parentResult: EvalQueryResult | undefined;
}>;

/** Grades the result of the query the user was shown. */
function _gradeQueryResult({
  question,
  answer,
  truth,
  parentResult,
}: GradeInputs): { pass: boolean; detail: string } {
  if (!answer.result) {
    return { pass: false, detail: answer.error ?? "no result" };
  }
  if (
    question.expectsChart &&
    (!answer.vizType || answer.vizType === "table")
  ) {
    return { pass: false, detail: "asked for a chart, got a table" };
  }
  try {
    return question.grade({
      result: answer.result,
      truth,
      parentResult,
      replyText: answer.assistantText,
    });
  } catch (error) {
    return {
      pass: false,
      detail: `grader error: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/** Grades one answer the way its question asks for. */
function _gradeResult(inputs: GradeInputs): { pass: boolean; detail: string } {
  const { question, answer, truth } = inputs;
  if (question.fitRegression) {
    return _gradeFitRegression({ slope: question.fitRegression.slope, answer });
  }
  if (question.withheldLabels) {
    const { withheldLabels } = question;
    return _gradeWithheldLabels({ withheldLabels, answer });
  }
  const writeVerdict = gradeDashboardWrites(question, answer, truth);
  if (writeVerdict) {
    return writeVerdict;
  }
  if (question.gradeText) {
    return _gradeTextOnlyAnswer({ gradeText: question.gradeText, answer });
  }
  return question.expectsNoQuery
    ? _gradeNoQuery(answer)
    : _gradeQueryResult(inputs);
}

/**
 * Grades one answer against the question's ground truth and policy. A
 * follow-up's grader also reads `parentResult`, the result of the question
 * it follows.
 */
export function gradeEvalAnswer(
  question: EvalQuestion,
  answer: EvalAnswer,
  truth: Readonly<Record<string, EvalQueryResult>>,
  parentResult?: EvalQueryResult,
): GradedAnswer {
  const verdict = _gradeResult({ question, answer, truth, parentResult });
  const questionsAsked = answer.clarifications.filter((clarification) => {
    return !clarification.isAutomatic;
  }).length;
  const { result, ...answerWithoutResult } = answer;
  return {
    id: question.id,
    category: question.category,
    prompt: question.prompt,
    pass: verdict.pass,
    detail: verdict.detail,
    questionsAsked,
    isNeedlessQuestion:
      question.clarification === "not_needed" && questionsAsked > 0,
    isMissedQuestion:
      question.clarification === "expected" && questionsAsked === 0,
    ...(answer.firstAttempt
      ? { isRepeat: isRepeatedAttempt(answer.firstAttempt, answer) }
      : {}),
    answer: {
      ...answerWithoutResult,
      resultColumns: result?.columns.map((column) => {
        return column.name;
      }),
      resultRowCount: result?.rows.length,
      resultPreview: result?.rows.slice(0, 5),
    },
  };
}
