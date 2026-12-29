import { Linter } from "eslint";
import { describe, expect, it } from "vitest";
import plugin from "../index";
import type { ESLint } from "eslint";

const LinterInstance: Linter = new Linter();
const config: Linter.Config[] = [
  {
    linterOptions: { reportUnusedDisableDirectives: "off" },
    /* oxlint-disable-next-line avandar/no-double-assertion --
       The @oxlint/plugins Plugin type does not overlap ESLint's Plugin type */
    plugins: { avandar: plugin as unknown as ESLint.Plugin },
    rules: { "avandar/require-disable-reason": "error" as const },
  },
];

function _getReports(source: string): string[] {
  return LinterInstance.verify(source, config).map(({ line, message }) => {
    return `${line}: ${message}`;
  });
}

function _buildMessage(rules: string): string {
  return `avlint-common-025: Rule disables need a reason. This disable of ${rules} gives none. Add \` -- <why this exception is valid>\` after the rule names.`;
}

it.each([
  "// oxlint-disable-next-line avandar/error-class-suffix\nexport class A extends Error {}",
  "export class A extends Error {} // eslint-disable-line avandar/error-class-suffix",
  "/* eslint-disable avandar/error-class-suffix */",
  "// oxlint-disable-next-line avandar/error-class-suffix --",
  "// oxlint-disable-next-line avandar/error-class-suffix --   ",
  "// oxlint-disable-next-line avandar/error-class-suffix -- ...",
  "/*\n  eslint-disable avandar/error-class-suffix\n  --\n*/",
  "// oxlint-disable-next-line no-console avandar/error-class-suffix",
])("reports an Avandar disable without a meaningful reason: %j", (source) => {
  expect(_getReports(source)).toEqual([
    `1: ${_buildMessage("`avandar/error-class-suffix`")}`,
  ]);
});

it("names every Avandar rule in one report and skips other rules", () => {
  expect(
    _getReports(
      "/* eslint-disable no-console, avandar/error-class-suffix,\n  avandar/private-helper-prefix */",
    ),
  ).toEqual([
    `1: ${_buildMessage("`avandar/error-class-suffix`, `avandar/private-helper-prefix`")}`,
  ]);
});

it("reports each unreasoned directive on its own line", () => {
  expect(
    _getReports(
      [
        "// oxlint-disable-next-line avandar/error-class-suffix -- Wire name",
        "export class A extends Error {}",
        "// oxlint-disable-next-line avandar/error-class-suffix",
        "export class B extends Error {}",
      ].join("\n"),
    ),
  ).toEqual([`3: ${_buildMessage("`avandar/error-class-suffix`")}`]);
});

it.each([
  "// oxlint-disable-next-line avandar/error-class-suffix -- Public API name\nexport class A extends Error {}",
  "/*\n  eslint-disable avandar/error-class-suffix\n  -- The class name is part\n  of a wire format.\n*/",
  "// eslint-disable-next-line no-console\nconsole.log(1);",
  "/* eslint-disable */",
  "/* eslint-enable avandar/error-class-suffix */",
  "// Write oxlint-disable-next-line avandar/error-class-suffix -- reason.",
  'const text = "// eslint-disable avandar/error-class-suffix";',
])("accepts a comment that has a reason or needs none: %j", (source) => {
  expect(_getReports(source)).toEqual([]);
});

const LISTED_RULE_NAMES: readonly string[] = [
  "max-lines",
  "eslint-js/max-lines",
  "import/no-default-export",
  "func-style",
  "react/no-multi-comp",
  "vitest/expect-expect",
  "typescript/no-explicit-any",
  "typescript/explicit-module-boundary-types",
];

/** Copies the test config with the rule set to the given entry. */
function _createConfigFromRuleEntry(
  ruleEntry: Linter.RuleEntry,
): Linter.Config[] {
  return config.map((entry) => {
    return { ...entry, rules: { "avandar/require-disable-reason": ruleEntry } };
  });
}

function _getListedReports(source: string): string[] {
  const listedConfig = _createConfigFromRuleEntry([
    "error",
    { ruleNames: LISTED_RULE_NAMES },
  ]);
  return LinterInstance.verify(source, listedConfig).map(
    ({ line, message }) => {
      return `${line}: ${message}`;
    },
  );
}

/** Rule disables the `ruleNames` option adds to the checked set. */
describe("ruleNames option", () => {
  it.each(LISTED_RULE_NAMES)("reports a bare disable of %s", (ruleName) => {
    expect(
      _getListedReports(`// oxlint-disable-next-line ${ruleName}\nrun();`),
    ).toEqual([`1: ${_buildMessage(`\`${ruleName}\``)}`]);
  });

  it.each(LISTED_RULE_NAMES)("accepts a reasoned disable of %s", (ruleName) => {
    expect(
      _getListedReports(
        `// oxlint-disable-next-line ${ruleName} -- Library contract\nrun();`,
      ),
    ).toEqual([]);
  });

  it.each([
    "// oxlint-disable-next-line typescript/no-unused-vars\nrun();",
    "/* eslint-disable max-lines-per-function */",
  ])("leaves an unlisted rule out of scope: %j", (source) => {
    expect(_getListedReports(source)).toEqual([]);
  });

  it.each([
    "@typescript-eslint/no-explicit-any",
    "no-explicit-any",
    "import-x/no-default-export",
    "jest/expect-expect",
  ])("reports the alias %s of a listed rule", (alias) => {
    expect(
      _getListedReports(`// oxlint-disable-next-line ${alias}\nrun();`),
    ).toEqual([`1: ${_buildMessage(`\`${alias}\``)}`]);
  });

  it("names only the listed rule of a several-rule directive", () => {
    expect(
      _getListedReports(
        "// oxlint-disable-next-line no-console, typescript/no-explicit-any\nrun();",
      ),
    ).toEqual([`1: ${_buildMessage("`typescript/no-explicit-any`")}`]);
  });

  it("checks only Avandar rules without the option", () => {
    expect(
      _getReports("// oxlint-disable-next-line typescript/no-explicit-any"),
    ).toEqual([]);
  });

  it("rejects a ruleNames option that is not a list of names", () => {
    const invalidConfig = _createConfigFromRuleEntry([
      "error",
      { ruleNames: "typescript/no-explicit-any" },
    ]);
    expect(() => {
      return LinterInstance.verify("run();", invalidConfig);
    }).toThrow(/should be array/);
  });
});
