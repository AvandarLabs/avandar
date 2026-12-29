import { Linter } from "eslint";
import { expect, it } from "vitest";
import plugin from "../index";
import type { ESLint } from "eslint";

const LinterInstance: Linter = new Linter();
const config: Linter.Config[] = [
  {
    plugins: {
      /* oxlint-disable-next-line avandar/no-double-assertion --
         The Oxlint plugin type (`@oxlint/plugins` Plugin) and ESLint.Plugin
         disagree on the rule `meta.fixable` value (`null`), so a single
         `as ESLint.Plugin` is rejected as not sufficiently overlapping. */
      avandar: plugin as unknown as ESLint.Plugin,
    },
    rules: { "avandar/function-length": "error" as const },
  },
];

function _getMessages(source: string): string[] {
  return LinterInstance.verify(source, config).map(({ message }) => {
    return message;
  });
}

function _buildExpectedMessage({
  name,
  lineCount,
}: {
  name: string;
  lineCount: number;
}): string {
  return [
    "avlint-common-006: Keep each function at 45 lines or fewer, not",
    `counting blank and comment lines. ${name} has ${lineCount} lines.`,
    "Split it into helpers that each do one step.",
    "See packages/lint/docs/rules/function-length.md.",
  ].join(" ");
}

/** Builds statement lines that each count toward a function's length. */
function _buildBodyLines(lineCount: number): string[] {
  return Array.from({ length: lineCount }, (_unused, index) => {
    return `  consume(${index});`;
  });
}

/** Builds an arrow callback spanning `lineCount` counted lines. */
function _buildCallback(lineCount: number): string {
  return ["() => {", ..._buildBodyLines(lineCount - 2), "}"].join("\n");
}

function _buildDeclaration({
  name,
  lineCount,
}: {
  name: string;
  lineCount: number;
}): string {
  return [`function ${name}() {`, ..._buildBodyLines(lineCount - 2), "}"].join(
    "\n",
  );
}

it("reports a function with 46 counted lines once", () => {
  expect(
    _getMessages(_buildDeclaration({ name: "run", lineCount: 46 })),
  ).toEqual([_buildExpectedMessage({ name: "Function 'run'", lineCount: 46 })]);
});

it("accepts a function with 45 counted lines", () => {
  expect(
    _getMessages(_buildDeclaration({ name: "run", lineCount: 45 })),
  ).toEqual([]);
});

it("does not count blank or comment lines", () => {
  const source = [
    "function run() {",
    ..._buildBodyLines(43).flatMap((line, index) => {
      return [line, "", index % 2 === 0 ? "  // note" : "  /* note */"];
    }),
    "  /*",
    "   * block",
    "   */",
    "}",
  ].join("\n");
  expect(_getMessages(source)).toEqual([]);
});

it.each([
  "describe",
  "suite",
  "context",
  "it",
  "test",
  "bench",
  "beforeEach",
  "afterEach",
  "beforeAll",
  "afterAll",
])("skips a long callback passed directly to %s", (callee) => {
  const source = `${callee}("case", ${_buildCallback(60)});`;
  expect(_getMessages(source)).toEqual([]);
});

it.each([
  'describe.each(rows)("case %s", CALLBACK);',
  'it.each(rows)("case %s", CALLBACK);',
  'test.describe.serial("case", CALLBACK);',
  'describe.skip("case", CALLBACK);',
  'test.step("case", CALLBACK);',
  "test.beforeAll(CALLBACK);",
  'test.afterEach("cleanup", CALLBACK);',
  'it.each`\n  value\n  ${1}\n`("case $value", CALLBACK);',
  "beforeEach(CALLBACK);",
])("skips a long callback passed to a chained test call: %s", (template) => {
  const source = template.replace("CALLBACK", _buildCallback(60));
  expect(_getMessages(source)).toEqual([]);
});

it("reports a long helper declared inside a test callback", () => {
  const source = [
    'describe("case", () => {',
    _buildDeclaration({ name: "helper", lineCount: 46 }),
    "});",
  ].join("\n");
  expect(_getMessages(source)).toEqual([
    _buildExpectedMessage({ name: "Function 'helper'", lineCount: 46 }),
  ]);
});

it.each([
  ["items.map(CALLBACK);", "Arrow function", 46],
  ["(CALLBACK)();", "Arrow function", 46],
  ["consume(describe, CALLBACK);", "Arrow function", 46],
  [
    "context.sourceCode.getAllComments().forEach(CALLBACK);",
    "Arrow function",
    46,
  ],
  ['context.route("case", CALLBACK);', "Arrow function", 46],
  ["test.items.map(CALLBACK);", "Arrow function", 46],
  ['describe.custom("case", CALLBACK);', "Arrow function", 46],
  [
    `class Runner {\n  run() {\n${_buildBodyLines(44).join("\n")}\n  }\n}`,
    "Method 'run'",
    46,
  ],
])("reports a long function outside test calls: %s", (template, name, size) => {
  const source = template.replace("CALLBACK", _buildCallback(46));
  expect(_getMessages(source)).toEqual([
    _buildExpectedMessage({ name, lineCount: size }),
  ]);
});
