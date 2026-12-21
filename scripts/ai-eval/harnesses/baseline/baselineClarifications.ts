import { DiscoveryCandidateValues } from "@/components/ChatPanel/ClarificationCard/DiscoveryCandidateValues/DiscoveryCandidateValues";
import { DiscoveryContinuationMessage } from "@/components/ChatPanel/DiscoveryContinuationMessage/DiscoveryContinuationMessage";
import { detectPii } from "@/components/privacy/privacy-helpers/detectPii/detectPii";
import { resolveEvalDiscovery } from "../../runtime/resolveEvalDiscovery";
import { SimulatedUser } from "../../runtime/SimulatedUser";
import type { EvalQuestion } from "../../EvalQuestion";
import type { EvalDatabase } from "../../runtime/EvalDatabase";
import type { SimulatedAnswer } from "../../runtime/SimulatedUser";
import type { EvalAnswer } from "../EvalHarness";
import type { DenoChatTurnResponse } from "./DenoChatTurnRunner";

/** A single message in the baseline chat thread. */
export type BaselineThreadMessage = {
  role: "user" | "assistant";
  content: string;
};

/** A clarification card returned by the baseline `chat` edge function. */
export type BaselineClarification = NonNullable<
  NonNullable<DenoChatTurnResponse["result"]>["clarification"]
>;

function _needsConsent(values: readonly string[]): boolean {
  return (
    values.length > 0 && detectPii({ values: [...values] }).severity !== "clean"
  );
}

type RecordUserAnswerOptions = {
  messages: BaselineThreadMessage[];
  clarification: BaselineClarification;
  userAnswer: SimulatedAnswer;
  answer: EvalAnswer;
  isAutomatic: boolean;
};

function _recordUserAnswer(options: Readonly<RecordUserAnswerOptions>): void {
  const { messages, clarification, userAnswer, answer, isAutomatic } = options;
  const threadText = SimulatedUser.toThreadText(userAnswer);
  const isDiscovery = clarification.responseShape.kind === "discovery";
  const sentValues =
    userAnswer.kind === "preset" && isDiscovery
      ? [userAnswer.value].flat()
      : [];
  answer.valuesSentToModel.push(...sentValues);
  answer.consentPrompts += _needsConsent(
    userAnswer.kind === "custom" ? [userAnswer.text] : sentValues,
  )
    ? 1
    : 0;
  answer.clarifications.push({
    kind: clarification.responseShape.kind,
    question: clarification.question,
    answer: threadText,
    isAutomatic,
  });
  messages.push({
    role: "user",
    content: isAutomatic
      ? DiscoveryContinuationMessage.toModelContent(threadText)
      : threadText,
  });
}

type DiscoveryShape = Extract<
  BaselineClarification["responseShape"],
  { kind: "discovery" }
>;

async function _resolveDiscoveryAnswer({
  database,
  shape,
  question,
}: {
  database: EvalDatabase;
  shape: DiscoveryShape;
  question: EvalQuestion;
}): Promise<{ userAnswer: SimulatedAnswer; isAutomatic: boolean }> {
  const candidateGroups = shape.candidateGroups ?? [];
  const resolved = await resolveEvalDiscovery(database, {
    query: shape.query,
    column: shape.column,
    candidateValues: [
      ...new Set([...shape.candidateValues, ...candidateGroups.flat()]),
    ],
  });
  const values = "values" in resolved ? resolved.values : [];
  const match = shape.multi
    ? DiscoveryCandidateValues.getGroupMatches({
        candidateGroups,
        discoveredValues: values,
      })
    : DiscoveryCandidateValues.getUniqueMatch({
        candidateValues: shape.candidateValues,
        discoveredValues: values,
      });
  if (match) {
    return { userAnswer: { kind: "preset", value: match }, isAutomatic: true };
  }
  const userAnswer =
    values.length > 0
      ? SimulatedUser.pickValues(values, question.user, question.prompt)
      : {
          kind: "custom" as const,
          text: SimulatedUser.answerFreeText(question.user),
        };
  return { userAnswer, isAutomatic: false };
}

type AnswerDiscoveryOptions = {
  database: EvalDatabase;
  messages: BaselineThreadMessage[];
  question: EvalQuestion;
  clarification: BaselineClarification;
  answer: EvalAnswer;
};

async function _answerDiscovery(
  options: Readonly<AnswerDiscoveryOptions>,
): Promise<void> {
  const { database, messages, question, clarification, answer } = options;
  const shape = clarification.responseShape;
  if (shape.kind !== "discovery") {
    return;
  }
  const { userAnswer, isAutomatic } = await _resolveDiscoveryAnswer({
    database,
    shape,
    question,
  });
  _recordUserAnswer({
    messages,
    clarification,
    userAnswer,
    answer,
    isAutomatic,
  });
}

/** Inputs for `answerBaselineClarification`. */
export type AnswerBaselineClarificationOptions = {
  database: EvalDatabase;
  messages: BaselineThreadMessage[];
  question: EvalQuestion;
  clarification: BaselineClarification;
  answer: EvalAnswer;
};

/** Answers a clarification card (discovery, options, or free text). */
export async function answerBaselineClarification(
  options: Readonly<AnswerBaselineClarificationOptions>,
): Promise<void> {
  const { database, messages, question, clarification, answer } = options;
  const shape = clarification.responseShape;
  if (shape.kind === "discovery") {
    await _answerDiscovery({
      database,
      messages,
      question,
      clarification,
      answer,
    });
    return;
  }
  const userAnswer: SimulatedAnswer =
    shape.kind === "fixed_options"
      ? SimulatedUser.answerOptions(shape.options, question.user)
      : { kind: "custom", text: SimulatedUser.answerFreeText(question.user) };
  _recordUserAnswer({
    messages,
    clarification,
    userAnswer,
    answer,
    isAutomatic: false,
  });
}
