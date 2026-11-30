import { Linter } from "eslint";
import { expect, it } from "vitest";
import plugin from "../index";
import type { ESLint } from "eslint";

const LinterInstance: Linter = new Linter();
const config: Linter.Config[] = [
  {
    linterOptions: { reportUnusedDisableDirectives: "off" },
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
  return `avlint-common-025: Avandar rule disables need a reason. This disable of ${rules} gives none. Add \` -- <why this exception is valid>\` after the rule names.`;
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
