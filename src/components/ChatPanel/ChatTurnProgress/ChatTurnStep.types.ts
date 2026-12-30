/**
 * What Avandar is doing while a chat reply is on its way, for the line of
 * words beside the moving dots. A closed list of ids, so a step can never
 * carry a question, an answer, a dataset or column name, or a value.
 */
export type ChatTurnStep =
  // Picked from what the user just did, before any work reports a step.
  | "using-answer"
  | "found-match"
  | "looking-another-way"
  | "fixing-error"
  | "working-on-case-type"
  | "working-on-question"
  // Reported by the turn when its work starts.
  | "reading-datasets"
  | "deciding"
  | "checking-values"
  | "getting-results"
  | "retrying-after-failure"
  | "retrying-after-no-match"
  | "preparing-for-dashboard"
  | "using-plugin"
  | "waiting-for-user"
  | "loading-offline-assistant";
