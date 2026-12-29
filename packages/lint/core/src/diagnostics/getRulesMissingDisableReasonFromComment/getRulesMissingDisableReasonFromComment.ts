/** Comment directive syntax: Oxlint and ESLint, or Stylelint. */
export type DisableDirectiveEngine = "native" | "css";

/** A comment's text, its directive syntax and the extra rules to check. */
type DisableReasonCommentOptions = Readonly<{
  comment: string;
  engine: DisableDirectiveEngine;
  ruleNames?: readonly string[];
}>;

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
 * Plugin names Oxlint implements natively, with the aliases it accepts for
 * them. Oxlint turns off a native rule for its bare base name or that name
 * under any plugin prefix, such as `no-explicit-any`, `eslint/no-explicit-any`
 * or `@typescript-eslint/no-explicit-any` for `typescript/no-explicit-any`,
 * while a JavaScript plugin rule is turned off only by its exact name.
 */
const NATIVE_PLUGIN_NAMES: ReadonlySet<string> = new Set([
  "eslint",
  "typescript",
  "@typescript-eslint",
  "react",
  "react-hooks",
  "react-perf",
  "unicorn",
  "oxc",
  "import",
  "import-x",
  "jsdoc",
  "jest",
  "vitest",
  "jsx-a11y",
  "jsx-a11y-x",
  "nextjs",
  "promise",
  "node",
  "vue",
]);

/** Returns the rule name after its last `/`, or the whole name. */
function _getBaseRuleName(ruleName: string): string {
  return ruleName.slice(ruleName.lastIndexOf("/") + 1);
}

/** Tells whether a rule name has no plugin or a native Oxlint plugin. */
function _isNativeOxlintRuleName(ruleName: string): boolean {
  const slashIndex = ruleName.lastIndexOf("/");
  return (
    slashIndex === -1 || NATIVE_PLUGIN_NAMES.has(ruleName.slice(0, slashIndex))
  );
}

/**
 * Tells whether a directive's rule name turns off one of the listed rules,
 * matching a native Oxlint rule by its base name as Oxlint does and every
 * other rule, including every Stylelint rule, by its exact name.
 */
function _isListedRuleName({
  directiveRuleName,
  engine,
  ruleNames,
}: Readonly<{
  directiveRuleName: string;
  engine: DisableDirectiveEngine;
  ruleNames: readonly string[];
}>): boolean {
  return ruleNames.some((listedRuleName) => {
    return (
      directiveRuleName === listedRuleName ||
      (engine === "native" &&
        _isNativeOxlintRuleName(listedRuleName) &&
        _getBaseRuleName(directiveRuleName) ===
          _getBaseRuleName(listedRuleName))
    );
  });
}

/**
 * Returns the `avandar/*` rules, and the rules `ruleNames` lists, that a
 * disable directive turns off without a meaningful ` -- reason`, each named
 * as the directive writes it. Like ESLint, Oxlint, and Stylelint, the
 * separator is two or more dashes between whitespace. A reason is meaningful
 * when it has a letter or a digit. Use it, for example, on each comment's
 * text without its delimiters. Non-directive comments and disables naming
 * none of those rules return `[]`.
 */
export function getRulesMissingDisableReasonFromComment({
  comment,
  engine,
  ruleNames = [],
}: DisableReasonCommentOptions): string[] {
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
    const directiveRuleName = rule.trim();
    const avandarRuleName = AVANDAR_RULE_PATTERN.exec(directiveRuleName)?.[0];
    if (avandarRuleName) {
      return [avandarRuleName];
    }
    return directiveRuleName &&
      _isListedRuleName({ directiveRuleName, engine, ruleNames })
      ? [directiveRuleName]
      : [];
  });
}

/**
 * Former name of `getRulesMissingDisableReasonFromComment`, from when it
 * checked only `avandar/*` rules. Use it, for example, in a caller not yet
 * moved to the new name.
 *
 * @deprecated Use `getRulesMissingDisableReasonFromComment`.
 */
export function getAvandarRulesMissingDisableReasonFromComment(
  options: DisableReasonCommentOptions,
): string[] {
  return getRulesMissingDisableReasonFromComment(options);
}
