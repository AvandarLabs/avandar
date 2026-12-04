import { BASIC_QUESTIONS } from "./covidBasicQuestions";
import { DASHBOARD_QUESTIONS } from "./covidDashboardQuestions";
import { HARD_QUESTIONS } from "./covidHardQuestions";
import { INTERMEDIATE_QUESTIONS } from "./covidIntermediateQuestions";
import { MENTION_QUESTIONS } from "./covidMentionQuestions";
import { FOLLOW_UP_QUESTIONS } from "./covidNonTechnicalQuestions/covidFollowUpQuestions.constants";
import { NON_TECHNICAL_QUESTIONS } from "./covidNonTechnicalQuestions/covidNonTechnicalQuestions";
import { PAGE_QUESTIONS } from "./covidPageQuestions";
import { SCHEMA_QUESTIONS } from "./covidSchemaQuestions";
import { createTryAgainQuestions } from "./covidTryAgainQuestions";
import type { EvalQuestion } from "../EvalQuestion";

/** Every COVID question, in the order the eval asks them. */
export const COVID_QUESTIONS: readonly EvalQuestion[] = [
  ...BASIC_QUESTIONS,
  ...INTERMEDIATE_QUESTIONS,
  ...HARD_QUESTIONS,
  ...NON_TECHNICAL_QUESTIONS,
  ...FOLLOW_UP_QUESTIONS,
  ...PAGE_QUESTIONS,
  ...MENTION_QUESTIONS,
  ...SCHEMA_QUESTIONS,
  ...DASHBOARD_QUESTIONS,
  ...createTryAgainQuestions([
    ...BASIC_QUESTIONS,
    ...NON_TECHNICAL_QUESTIONS,
    ...SCHEMA_QUESTIONS,
    ...DASHBOARD_QUESTIONS,
  ]),
];
