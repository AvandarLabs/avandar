import { Linter } from "eslint";
import { expect, it } from "vitest";
import plugin from "../index";
import type { ESLint } from "eslint";

const LinterInstance: Linter = new Linter();
const config: Linter.Config[] = [
  {
    /* oxlint-disable-next-line avandar/no-double-assertion --
       The oxlint plugin's rule type does not overlap ESLint's RuleDefinition,
       so TypeScript cannot prove the plugin is an ESLint.Plugin. */
    plugins: { avandar: plugin as unknown as ESLint.Plugin },
    rules: { "avandar/collection-loops": "error" as const },
  },
];

function _getReports(source: string): string[] {
  return LinterInstance.verify(source, config).map(({ line, message }) => {
    return `${line}: ${message}`;
  });
}

function _buildExpectedMessage(kind: string): string {
  return [
    "avlint-common-009: Iterate collections with array methods such as `map`,",
    `\`filter\` and \`reduce\`. This ${kind} loop walks a collection.`,
    "Rewrite it with an array method, or keep it with a reasoned disable when",
    "it needs early exit, sparse-array or mid-loop-mutation semantics.",
    "See packages/lint/docs/rules/imperative-syntax.md.",
  ].join(" ");
}

const FOR_OF = "`for...of`";
const FOR_IN = "`for...in`";
const INDEX_FOR = "index `for`";

it.each([
  ["for (const item of items) { consume(item); }", FOR_OF],
  [
    "for (const [key, value] of Object.entries(record)) { use(key, value); }",
    FOR_OF,
  ],
  ["for (const key in record) { consume(key); }", FOR_IN],
  ["for (let i = 0; i < items.length; i++) { consume(items[i]); }", INDEX_FOR],
  ["for (let i = 0; i < items.length; ++i) { consume(items[i]); }", INDEX_FOR],
  [
    "for (let i = 0; i < items.length; i += 1) { consume(items[i]); }",
    INDEX_FOR,
  ],
  ["for (var i = 0; i < items.length; i++) { consume(items[i]); }", INDEX_FOR],
  ["for (let i = 0; i < this.rows[0].length; i++) { consume(i); }", INDEX_FOR],
  [
    "for (let i = 0; i < items.length; i++) { const j = i; consume(j); }",
    INDEX_FOR,
  ],
  ["for (let i = 0; i < items.length; i++) { other += 1; }", INDEX_FOR],
  [
    "for (let i = 0; i < items.length; i++) { run(() => { i += 1; }); }",
    INDEX_FOR,
  ],
  [
    "for (let i = 0; i < items.length; i++) { for (let i = 0; i < 3; i++) { consume(i); } }",
    INDEX_FOR,
  ],
  [
    "for (let i = 0; i < items.length; i++) { { let i = 5; i++; consume(i); } }",
    INDEX_FOR,
  ],
  [
    "async function run() { for (const item of await load()) { consume(item); } }",
    FOR_OF,
  ],
  [
    "async function run() { for (const key in await load()) { consume(key); } }",
    FOR_IN,
  ],
  [
    "function* walk() { for (const item of yield items) { consume(item); } }",
    FOR_OF,
  ],
])("reports a collection loop: %s", (source, kind) => {
  expect(_getReports(source)).toEqual([`1: ${_buildExpectedMessage(kind)}`]);
});

it.each([
  "async function run() { for (const item of items) { await save(item); } }",
  "async function run() { for (const key in record) { await save(key); } }",
  "async function run() { for (let i = 0; i < items.length; i++) { await save(items[i]); } }",
  "async function run() { for (let i = 0; i < (await load()).length; i++) { consume(i); } }",
  "async function run() { for (const item of items) { await using handle = open(item); } }",
  "async function run() { for (await using handle of handles) { consume(handle); } }",
  "async function run() { for (const item of items) { if (item) { await save(item); } } }",
  "async function run() { for await (const item of stream) { consume(item); } }",
  "function* walk() { for (const item of items) { yield item; } }",
  "function* walk() { for (const item of items) { yield* item.children; } }",
  "function* walk() { for (let i = 0; i < items.length; i++) { yield items[i]; } }",
  "function* walk() { for (let i = 0; i < (yield items).length; i++) { consume(i); } }",
  "while (queue.length > 0) { consume(queue.pop()); }",
  "do { consume(queue.pop()); } while (queue.length > 0);",
  "for (let i = 0; i < 10; i++) { consume(i); }",
  "for (let i = 0; i < count; i++) { consume(i); }",
  "for (let i = 0; i < items.size; i++) { consume(i); }",
  "for (let i = 0; i < items.length; i += 4) { consume(items[i]); }",
  "for (let i = 0; i < items.length; i = i + 1) { consume(items[i]); }",
  "for (let i = 1; i < items.length; i++) { consume(items[i]); }",
  "for (let i = start; i < items.length; i++) { consume(items[i]); }",
  "for (let i = items.length - 1; i >= 0; i--) { consume(items[i]); }",
  "for (let i = 0; i <= items.length; i++) { consume(i); }",
  "for (let i = 0; items.length > i; i++) { consume(i); }",
  "for (let i = 0; i < other.length; j++) { consume(i); }",
  "for (let i = 0; j < items.length; i++) { consume(i); }",
  "for (let i = 0; i < items.length && isRunning; i++) { consume(i); }",
  "for (let i = 0; i < items['length']; i++) { consume(i); }",
  "for (let i = 0, j = 0; i < items.length; i++) { consume(i + j); }",
  "for (i = 0; i < items.length; i++) { consume(i); }",
  "for (;;) { if (isDone()) { break; } }",
  "for (let i = 0; i < items.length; i++) { if (skip(i)) { i += 1; } }",
  "for (let i = 0; i < items.length; i++) { if (skip(i)) { i++; } }",
  "for (let i = 0; i < items.length; i++) { if (skip(i)) { --i; } }",
  "for (let i = 0; i < items.length; i++) { i = jump(i); }",
  "for (let i = 0; i < items.length; i++) { [i] = [jump(i)]; }",
  "for (let i = 0; i < items.length; i++) { ({ i } = jump(i)); }",
  "for (let i = 0; i < items.length; i++) { ({ cursor: i = 0 } = jump(i)); }",
])("does not report an exempt loop: %s", (source) => {
  expect(_getReports(source)).toEqual([]);
});

it("does not let an await inside a nested callback exempt the loop", () => {
  const source = [
    "async function run() {",
    "  for (const item of items) {",
    "    items.forEach(async (other) => { await save(item, other); });",
    "  }",
    "}",
  ].join("\n");
  expect(_getReports(source)).toEqual([`2: ${_buildExpectedMessage(FOR_OF)}`]);
});

it("does not let a yield inside a nested generator exempt the loop", () => {
  const source = [
    "for (const item of items) {",
    "  register(function* () { yield item; });",
    "}",
  ].join("\n");
  expect(_getReports(source)).toEqual([`1: ${_buildExpectedMessage(FOR_OF)}`]);
});

it("does not let an await outside the loop exempt it", () => {
  const source = [
    "async function run() {",
    "  const rows = await load();",
    "  for (const row of rows) { consume(row); }",
    "}",
  ].join("\n");
  expect(_getReports(source)).toEqual([`3: ${_buildExpectedMessage(FOR_OF)}`]);
});

it("exempts every loop around an await in the same function", () => {
  const source = [
    "async function run() {",
    "  for (const row of rows) {",
    "    for (const cell of row) { await save(cell); }",
    "  }",
    "}",
  ].join("\n");
  expect(_getReports(source)).toEqual([]);
});

it("reports each nested collection loop once", () => {
  const source = [
    "for (const row of rows) {",
    "  for (const key in row) { consume(key); }",
    "}",
  ].join("\n");
  expect(_getReports(source)).toEqual([
    `1: ${_buildExpectedMessage(FOR_OF)}`,
    `2: ${_buildExpectedMessage(FOR_IN)}`,
  ]);
});

it("reports a labeled loop once", () => {
  const source = [
    "outer: for (const row of rows) {",
    "  for (let i = 1; i < row.length; i++) {",
    "    if (row[i]) { break outer; }",
    "  }",
    "}",
  ].join("\n");
  expect(_getReports(source)).toEqual([`1: ${_buildExpectedMessage(FOR_OF)}`]);
});

it("suppresses a loop under a reasoned disable", () => {
  const source = [
    "// eslint-disable-next-line avandar/collection-loops -- Early exit",
    "for (const item of items) { if (item) { break; } }",
  ].join("\n");
  expect(_getReports(source)).toEqual([]);
});
