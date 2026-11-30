/** Comment directive syntax: Oxlint and ESLint, or Stylelint. */
export type DisableDirectiveEngine = "native" | "css";

/** Directive prefix and rule-name separator for one engine. */
type DirectiveSyntax = { directive: RegExp; ruleSeparator: RegExp };

const DIRECTIVE_SYNTAXES: Readonly<
  Record<DisableDirectiveEngine, DirectiveSyntax>
> = {
  native: {
    directive: /^\s*(?:eslint|oxlint)-disable(?:-line|-next-line)?(?=\s|$)/,
    ruleSeparator: /[\s,]+/,
  },
  css: {
    directive: /^\s*stylelint-disable(?:-line|-next-line)?(?=\s|$)/,
    ruleSeparator: /,/,
  },
};
const REASON_SEPARATOR_PATTERN: RegExp = /\s-{2,}(?:\s|$)/;
const MEANINGFUL_REASON_PATTERN: RegExp = /[\p{L}\p{N}]/u;
const AVANDAR_RULE_PATTERN: RegExp = /^avandar\/[a-z\d]+(?:-[a-z\d]+)*/;

/**
 * Returns the `avandar/*` rules a disable directive turns off without a
 * meaningful ` -- reason`. Like ESLint, Oxlint, and Stylelint, the separator
 * is two or more dashes between whitespace. A reason is meaningful when it has
 * a letter or a digit. Use it, for example, on each comment's text without
 * its delimiters. Non-directive comments and disables naming no Avandar rule
 * return `[]`.
 */
export function getAvandarRulesMissingDisableReasonFromComment({
  comment,
  engine,
}: Readonly<{ comment: string; engine: DisableDirectiveEngine }>): string[] {
  const syntax = DIRECTIVE_SYNTAXES[engine];
  const directive = syntax.directive.exec(comment);
  if (!directive) {
    return [];
  }
  const payload = comment.slice(directive[0].length);
  const separator = REASON_SEPARATOR_PATTERN.exec(payload);
  const ruleList = separator ? payload.slice(0, separator.index) : payload;
  const reason = separator
    ? payload.slice(separator.index + separator[0].length)
    : "";
  if (MEANINGFUL_REASON_PATTERN.test(reason)) {
    return [];
  }
  return ruleList.split(syntax.ruleSeparator).flatMap((rule) => {
    const ruleName = AVANDAR_RULE_PATTERN.exec(rule.trim())?.[0];
    return ruleName ? [ruleName] : [];
  });
}
