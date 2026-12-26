const RULE_ID_PATTERN: RegExp = /^avlint-(common|ts|css|sql|py|rs)-\d{3}$/;
const DOCUMENTATION_PATH_PATTERN: RegExp =
  /^packages\/lint\/docs\/rules\/[\w.-]+\.md(?:#[\w-]+)?$/;

/** Parts of one guided lint diagnostic. */
export type DiagnosticMessageParts = {
  /** Canonical catalog ID, such as `avlint-ts-017`. */
  ruleId: string;

  /** The convention the code violates. */
  requirement: string;

  /** The exact local fact that violates it. */
  fact: string;

  /** The immediate repair objective. */
  objective: string;

  /**
   * Repo-relative rule page. Pass it only when the repair branches, because
   * Oxlint's `agent` format never prints rule metadata URLs.
   */
  rulePagePath?: string;
};

function _toSentence({
  name,
  text,
}: Readonly<{ name: string; text: string }>): string {
  const sentence = text.trim();
  if (!sentence) {
    throw new Error(`Diagnostic ${name} must not be empty`);
  }
  return /[.?!]$/.test(sentence) ? sentence : `${sentence}.`;
}

/**
 * Builds the terse diagnostic text shared by every guided Avandar rule.
 * Use it, for example, for a rule's `messages` entry, keeping `{{data}}`
 * placeholders for the engine to fill in.
 */
export function buildDiagnosticMessage({
  ruleId,
  requirement,
  fact,
  objective,
  rulePagePath,
}: Readonly<DiagnosticMessageParts>): string {
  if (!RULE_ID_PATTERN.test(ruleId)) {
    throw new Error("Diagnostic messages require a canonical rule ID");
  }
  if (
    rulePagePath !== undefined &&
    !DOCUMENTATION_PATH_PATTERN.test(rulePagePath)
  ) {
    throw new Error(
      "Diagnostic documentation path must be a packages/lint/docs/rules page",
    );
  }
  const sentences = [
    _toSentence({ name: "requirement", text: requirement }),
    _toSentence({ name: "fact", text: fact }),
    _toSentence({ name: "objective", text: objective }),
    ...(rulePagePath ? [`See ${rulePagePath}.`] : []),
  ];
  return `${ruleId}: ${sentences.join(" ")}`;
}
