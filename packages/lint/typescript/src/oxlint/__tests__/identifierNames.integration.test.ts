import { Linter } from "eslint";
import { expect, it } from "vitest";
import plugin from "../index";
import type { ESLint } from "eslint";

const LinterInstance: Linter = new Linter();
const config: Linter.Config[] = [
  {
    plugins: { avandar: plugin as unknown as ESLint.Plugin },
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    rules: { "avandar/identifier-names": "error" as const },
  },
];

function _buildExpectedMessage(name: string): string {
  return [
    "avlint-common-008: Name each binding for the value it holds.",
    `\`${name}\` is a vague name.`,
    "Rename it with a noun that says what it holds, such as nextPage or",
    "rowCount.",
    "See packages/lint/docs/rules/identifier-names.md.",
  ].join(" ");
}

function _getReports(source: string): string[] {
  return LinterInstance.verify(source, config).map(
    ({ line, column, message }) => {
      return `${line}:${column}: ${message}`;
    },
  );
}

function _expectReports({
  source,
  reports,
}: {
  source: string;
  reports: ReadonlyArray<readonly [string, string]>;
}): void {
  expect(_getReports(source)).toEqual(
    reports.map(([position, name]) => {
      return `${position}: ${_buildExpectedMessage(name)}`;
    }),
  );
}

it.each([
  ["const next = 1;", "1:7", "next"],
  ["let prev;", "1:5", "prev"],
  ["var val = 1;", "1:5", "val"],
  ["const n = 1;", "1:7", "n"],
  ["const matrix = [];", "1:7", "matrix"],
  ["const [next] = rows;", "1:8", "next"],
  ["const [, ...prev] = rows;", "1:13", "prev"],
  ["const [val = 1] = rows;", "1:8", "val"],
  ["const { next } = page;", "1:9", "next"],
  ["const { cursor: prev } = page;", "1:17", "prev"],
  ["const { cursor: { n } } = page;", "1:19", "n"],
  ["const { val = 1 } = page;", "1:9", "val"],
  ["const { ...matrix } = page;", "1:12", "matrix"],
  ["for (const next of rows) {}", "1:12", "next"],
  ["function next() {}", "1:10", "next"],
  ["const read = function prev() {};", "1:23", "prev"],
  ["class matrix {}", "1:7", "matrix"],
  ["const Store = class val {};", "1:21", "val"],
  ["function read(n) {}", "1:15", "n"],
  ["const read = (next) => next;", "1:15", "next"],
  ["function read({ prev }) {}", "1:17", "prev"],
  ["function read([val]) {}", "1:16", "val"],
  ["function read(...matrix) {}", "1:18", "matrix"],
  ["function read(n = 1) {}", "1:15", "n"],
  ["try {} catch (next) {}", "1:15", "next"],
  ["try {} catch ({ prev }) {}", "1:17", "prev"],
  ['import { next } from "x";', "1:10", "next"],
  ['import { page as prev } from "x";', "1:18", "prev"],
  ['import val from "x";', "1:8", "val"],
  ['import * as matrix from "x";', "1:13", "matrix"],
])("reports a binding: %s", (source, position, name) => {
  _expectReports({ source, reports: [[position, name]] });
});

it.each([
  "const idx = 1;",
  "const nextPage = 1;",
  "const prevRow = 1;",
  "const values = [];",
  "const numPeople = 1;",
  "const page = { next: 1, prev: 2, val: 3, n: 4, matrix: [] };",
  "const page = { next() {} };",
  "class Store { next = 1; prev() {} static val = 2; #n = 3; }",
  "iterator.next();",
  "page.prev = 1;",
  "const { next: nextPage } = page;",
  'import { next as nextPage } from "x";',
  "const nextPage = 1;\nexport { nextPage as next };",
  'export { next } from "x";',
  'export * as matrix from "x";',
  "next: for (;;) { break next; }",
  "const element = <Pager next={1} prev />;",
  "console.log(n, next, val);",
  "n = 1;",
])("does not report a non-binding: %s", (source) => {
  expect(_getReports(source)).toEqual([]);
});

it("reports each binding once, at its declaration", () => {
  _expectReports({
    source: [
      "function walk(next) {",
      "  const prev = next;",
      "  return [prev, next];",
      "}",
      "class n {}",
    ].join("\n"),
    reports: [
      ["1:15", "next"],
      ["2:9", "prev"],
      ["5:7", "n"],
    ],
  });
});

it("reports every denied binding in one pattern", () => {
  _expectReports({
    source: "const [next, { prev, n }, ...val] = rows;",
    reports: [
      ["1:8", "next"],
      ["1:16", "prev"],
      ["1:22", "n"],
      ["1:30", "val"],
    ],
  });
});

it("suppresses a binding under a reasoned disable", () => {
  const source = [
    "// eslint-disable-next-line avandar/identifier-names -- Math formula name",
    "const n = 1;",
  ].join("\n");
  expect(_getReports(source)).toEqual([]);
});
