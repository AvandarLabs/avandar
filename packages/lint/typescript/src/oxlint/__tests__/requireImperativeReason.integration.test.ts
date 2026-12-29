import { describeRuleFixtures } from "./OxlintRuleTestHelpers";
import type { RuleFixture } from "./OxlintRuleTestHelpers";

function _buildReport(
  options: Readonly<{ line: number; kind: string }>,
): string {
  return [
    `${options.line}: avlint-common-009: Iterate collections with array`,
    "methods, or give an imperative loop a reasoned disable. This",
    `${options.kind} loop is bounded by a \`.length\`, so it walks a`,
    "collection. Rewrite it with an array method, or keep it with a reasoned",
    "disable that names the semantics it needs, such as a reverse walk, a",
    "stride or a queue that grows during the walk.",
    "See packages/lint/docs/rules/require-imperative-reason.md.",
  ].join(" ");
}

const DECLARATIONS: readonly string[] = [
  "declare const items: number[];",
  "declare const queue: number[];",
  "declare function consume(value: unknown): void;",
  "declare function work(value: unknown): Promise<void>;",
];

/** Wraps loop lines in a function after the shared declarations. */
function _buildSource(lines: readonly string[]): string {
  const bodyLines = lines.map((line) => {
    return `  ${line}`;
  });
  return [
    ...DECLARATIONS,
    "export async function run(): Promise<void> {",
    ...bodyLines,
    "}",
    "",
  ].join("\n");
}

const FIRST_LOOP_LINE: number = DECLARATIONS.length + 2;

const REPORTED_FIXTURES: readonly RuleFixture[] = [
  {
    path: "src/whileIndex.ts",
    source: _buildSource([
      "let index = 0;",
      "while (index < items.length) {",
      "  consume(items[index]);",
      "  index += 1;",
      "}",
    ]),
    reports: [_buildReport({ line: FIRST_LOOP_LINE + 1, kind: "`while`" })],
  },
  {
    path: "src/whileQueue.ts",
    source: _buildSource([
      "while (queue.length > 0) {",
      "  consume(queue.shift());",
      "}",
    ]),
    reports: [_buildReport({ line: FIRST_LOOP_LINE, kind: "`while`" })],
  },
  {
    path: "src/doWhile.ts",
    source: _buildSource(["do {", "  queue.pop();", "} while (queue.length);"]),
    reports: [_buildReport({ line: FIRST_LOOP_LINE, kind: "`do...while`" })],
  },
  {
    path: "src/reverseFor.ts",
    source: _buildSource([
      "for (let index = items.length - 1; index >= 0; index -= 1) {",
      "  consume(items[index]);",
      "}",
    ]),
    reports: [_buildReport({ line: FIRST_LOOP_LINE, kind: "`for`" })],
  },
  {
    path: "src/strideFor.ts",
    source: _buildSource([
      "for (let index = 0; index < items.length; index += 2) {",
      "  consume(items[index]);",
      "}",
    ]),
    reports: [_buildReport({ line: FIRST_LOOP_LINE, kind: "`for`" })],
  },
  {
    path: "src/optionalLength.ts",
    source: _buildSource(["while (queue?.length) {", "  queue.pop();", "}"]),
    reports: [_buildReport({ line: FIRST_LOOP_LINE, kind: "`while`" })],
  },
  {
    path: "src/nestedAwait.ts",
    source: _buildSource([
      "while (queue.length) {",
      "  items.forEach(async (item) => {",
      "    await work(item);",
      "  });",
      "  queue.pop();",
      "}",
    ]),
    reports: [_buildReport({ line: FIRST_LOOP_LINE, kind: "`while`" })],
  },
  {
    path: "src/plainWalkWritingIndex.ts",
    source: _buildSource([
      "for (let index = 0; index < items.length; index++) {",
      "  if (items[index] === 0) {",
      "    index += 1;",
      "  }",
      "}",
    ]),
    reports: [_buildReport({ line: FIRST_LOOP_LINE, kind: "`for`" })],
  },
];

const ACCEPTED_FIXTURES: readonly RuleFixture[] = [
  {
    path: "src/plainWalk.ts",
    source: _buildSource([
      "for (let index = 0; index < items.length; index++) {",
      "  consume(items[index]);",
      "}",
    ]),
    reports: [],
  },
  {
    path: "src/plainWalkWritingShadow.ts",
    source: _buildSource([
      "for (let index = 0; index < items.length; index++) {",
      "  items.forEach((item) => {",
      "    let index = item;",
      "    index += 1;",
      "    consume(index);",
      "  });",
      "}",
    ]),
    reports: [],
  },
  {
    path: "src/forOf.ts",
    source: _buildSource([
      "for (const item of items) {",
      "  consume(item);",
      "}",
    ]),
    reports: [],
  },
  {
    path: "src/unbounded.ts",
    source: _buildSource([
      "let attempts = 0;",
      "while (attempts < 3) {",
      "  attempts += 1;",
      "}",
      "for (let index = 0; index < attempts; index++) {",
      "  consume(index);",
      "}",
      "while (Math.random() > 0.5) {",
      "  consume(items);",
      "}",
      'while (items["length"] > 0) {',
      "  items.pop();",
      "}",
      "while (items.some(() => items.length > 1)) {",
      "  items.pop();",
      "}",
    ]),
    reports: [],
  },
  {
    path: "src/awaited.ts",
    source: _buildSource([
      "while (queue.length) {",
      "  await work(queue.shift());",
      "}",
      "do {",
      "  await work(queue.pop());",
      "} while (queue.length);",
      "for (let index = items.length - 1; index >= 0; index -= 1) {",
      "  await work(items[index]);",
      "}",
    ]),
    reports: [],
  },
  {
    path: "src/generator.ts",
    source: [
      ...DECLARATIONS,
      "export function* drain(): Generator<number | undefined> {",
      "  while (queue.length) {",
      "    yield queue.pop();",
      "  }",
      "}",
      "",
    ].join("\n"),
    reports: [],
  },
  {
    path: "src/reasoned.ts",
    source: _buildSource([
      "// oxlint-disable-next-line avandar/require-imperative-reason -- Queue grows during the walk",
      "while (queue.length) {",
      "  queue.pop();",
      "}",
    ]),
    reports: [],
  },
];

describeRuleFixtures({
  ruleName: "require-imperative-reason",
  pageName: "require-imperative-reason",
  fixtures: [...REPORTED_FIXTURES, ...ACCEPTED_FIXTURES],
});
