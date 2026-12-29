import { Linter } from "eslint";
import { expect, it } from "vitest";
import plugin from "../index";
import type { ESLint } from "eslint";

const LinterInstance: Linter = new Linter();
const config: Linter.Config[] = [
  {
    /* oxlint-disable-next-line avandar/no-double-assertion --
       the plugin is typed by @oxlint/plugins, which the ESLint Linter
       config types do not accept, so the test passes it through the
       ESLint Plugin shape */
    plugins: { avandar: plugin as unknown as ESLint.Plugin },
    rules: { "avandar/early-exit-loops": "error" as const },
  },
];

function _getReports(source: string): string[] {
  return LinterInstance.verify(source, config).map(({ line, message }) => {
    return `${line}: ${message}`;
  });
}

function _buildExpectedMessage({
  kind,
  method,
}: Readonly<{ kind: string; method: string }>): string {
  return [
    "avlint-common-009: Write an early-exit search as `find`, `findIndex`,",
    `\`some\` or \`every\`. This ${kind} loop returns at the first match, like`,
    `${method}. Rewrite it with ${method}.`,
    "See packages/lint/docs/rules/early-exit-loops.md.",
  ].join(" ");
}

/** Wraps a loop in a function, followed by the statement after the loop. */
function _wrap({ loop, after }: { loop: string; after: string }): string {
  return `function search(items) { ${loop} ${after} }`;
}

const FOR_OF = "`for...of`";
const INDEX_FOR = "index `for`";
const NESTED_FOR = "nested index `for`";
const FIND = "`find`";
const FIND_INDEX = "`findIndex`";
const SOME = "`some`";
const EVERY = "`every`";
const NESTED_FIND_INDEX = "nested `findIndex` calls";

it.each([
  [
    _wrap({
      loop: "for (const item of items) { if (isMatch(item)) { return item; } }",
      after: "return undefined;",
    }),
    FOR_OF,
    FIND,
  ],
  [
    _wrap({
      loop: "for (const item of items) { if (isMatch(item)) return item; }",
      after: "return;",
    }),
    FOR_OF,
    FIND,
  ],
  [
    _wrap({
      loop: "for (let i = 0; i < items.length; i++) { if (isMatch(items[i])) { return items[i]; } }",
      after: "return undefined;",
    }),
    INDEX_FOR,
    FIND,
  ],
  [
    _wrap({
      loop: "for (let i = 0; i < items.length; i++) { if (isMatch(items[i])) { return i; } }",
      after: "return -1;",
    }),
    INDEX_FOR,
    FIND_INDEX,
  ],
  [
    _wrap({
      loop: "for (const item of items) { const key = toKey(item); if (seen.has(key)) { return true; } }",
      after: "return false;",
    }),
    FOR_OF,
    SOME,
  ],
  [
    _wrap({
      loop: "for (const [key, value] of entries) { if (!isValid(key, value)) { return false; } }",
      after: "return true;",
    }),
    FOR_OF,
    EVERY,
  ],
  [
    _wrap({
      loop: "for (let i = 0; i < items.length; i += 1) { const item = items[i]; if (!item) { return false; } }",
      after: "return true;",
    }),
    INDEX_FOR,
    EVERY,
  ],
])("reports an early-exit loop: %s", (source, kind, method) => {
  expect(_getReports(source)).toEqual([
    `1: ${_buildExpectedMessage({ kind, method })}`,
  ]);
});

it("reports a nested pair search that nested findIndex calls express", () => {
  const source = [
    "function findPair(items) {",
    "  for (let left = 0; left < items.length; left += 1) {",
    "    for (let right = left + 1; right < items.length; right += 1) {",
    "      if (shouldMerge(items[left], items[right])) {",
    "        return [left, right];",
    "      }",
    "    }",
    "  }",
    "  return undefined;",
    "}",
  ].join("\n");
  expect(_getReports(source)).toEqual([
    `2: ${_buildExpectedMessage({ kind: NESTED_FOR, method: NESTED_FIND_INDEX })}`,
  ]);
});

it.each([
  [
    "accumulation",
    _wrap({
      loop: "for (const item of items) { total += item; if (total > 10) { return true; } }",
      after: "return false;",
    }),
  ],
  [
    "mutation",
    _wrap({
      loop: "for (const item of items) { const key = seen.add(item); if (key) { return true; } }",
      after: "return false;",
    }),
  ],
  [
    "a push call",
    _wrap({
      loop: "for (const item of items) { const size = list.push(item); if (size > 3) { return true; } }",
      after: "return false;",
    }),
  ],
  [
    "an update expression",
    _wrap({
      loop: "for (const item of items) { const count = seen++; if (count > item) { return true; } }",
      after: "return false;",
    }),
  ],
  [
    "an await",
    `async ${_wrap({ loop: "for (const item of items) { const row = await load(item); if (row) { return true; } }", after: "return false;" })}`,
  ],
  [
    "a yield",
    `function* walk(items) { for (const item of items) { const sent = yield item; if (sent) { return true; } } return false; }`,
  ],
  [
    "an else branch",
    _wrap({
      loop: "for (const item of items) { if (isMatch(item)) { return item; } else { log(item); } }",
      after: "return undefined;",
    }),
  ],
  [
    "a statement after the if",
    _wrap({
      loop: "for (const item of items) { if (isMatch(item)) { return item; } log(item); }",
      after: "return undefined;",
    }),
  ],
  [
    "a statement before the return",
    _wrap({
      loop: "for (const item of items) { if (isMatch(item)) { log(item); return item; } }",
      after: "return undefined;",
    }),
  ],
  [
    "a let declaration",
    _wrap({
      loop: "for (const item of items) { let key = toKey(item); if (key) { return true; } }",
      after: "return false;",
    }),
  ],
  [
    "a non-matching return after the loop",
    _wrap({
      loop: "for (const item of items) { if (isMatch(item)) { return item; } }",
      after: "return fallback;",
    }),
  ],
  [
    "a same boolean after the loop",
    _wrap({
      loop: "for (const item of items) { if (isMatch(item)) { return true; } }",
      after: "return true;",
    }),
  ],
  [
    "an index returned with undefined after the loop",
    _wrap({
      loop: "for (let i = 0; i < items.length; i++) { if (isMatch(items[i])) { return i; } }",
      after: "return undefined;",
    }),
  ],
  [
    "no return after the loop",
    _wrap({
      loop: "for (const item of items) { if (isMatch(item)) { return true; } }",
      after: "log(items);",
    }),
  ],
  [
    "a computed return value",
    _wrap({
      loop: "for (const item of items) { if (isMatch(item)) { return item.name; } }",
      after: "return undefined;",
    }),
  ],
  [
    "an element of another array",
    _wrap({
      loop: "for (let i = 0; i < items.length; i++) { if (isMatch(items[i])) { return others[i]; } }",
      after: "return undefined;",
    }),
  ],
  [
    "a labeled loop",
    _wrap({
      loop: "outer: for (const item of items) { if (isMatch(item)) { return true; } }",
      after: "return false;",
    }),
  ],
  [
    "a continue",
    _wrap({
      loop: "for (const item of items) { if (!item) continue; if (isMatch(item)) { return true; } }",
      after: "return false;",
    }),
  ],
  [
    "a break",
    _wrap({
      loop: "for (const item of items) { if (isMatch(item)) { break; } }",
      after: "return false;",
    }),
  ],
  [
    "the loop item from a non-unit-step walk",
    _wrap({
      loop: "for (let i = 0; i < items.length; i += 2) { if (isMatch(items[i])) { return items[i]; } }",
      after: "return undefined;",
    }),
  ],
  [
    "the loop item from a walk starting above zero",
    _wrap({
      loop: "for (let i = 1; i < items.length; i++) { if (isMatch(items[i])) { return items[i]; } }",
      after: "return undefined;",
    }),
  ],
  [
    "an array-destructured item returned",
    _wrap({
      loop: "for (const [key, value] of entries) { if (isMatch(value)) { return key; } }",
      after: "return undefined;",
    }),
  ],
  [
    "an object-destructured item returned",
    _wrap({
      loop: "for (const { a } of items) { if (isMatch(a)) { return a; } }",
      after: "return undefined;",
    }),
  ],
  [
    "an outer binding as the loop item",
    `let item; ${_wrap({ loop: "for (item of items) { if (isMatch(item)) { return item; } }", after: "return undefined;" })}`,
  ],
  [
    "an outer binding as the loop item of a boolean search",
    `let item; ${_wrap({ loop: "for (item of items) { if (isMatch(item)) { return true; } }", after: "return false;" })}`,
  ],
  [
    "a delete operator",
    _wrap({
      loop: "for (const key of keys) { const isGone = delete record[key]; if (isGone) { return true; } }",
      after: "return false;",
    }),
  ],
  [
    "a for...in loop",
    _wrap({
      loop: "for (const key in record) { if (isMatch(key)) { return true; } }",
      after: "return false;",
    }),
  ],
  [
    "a for await loop",
    `async ${_wrap({ loop: "for await (const item of stream) { if (isMatch(item)) { return item; } }", after: "return undefined;" })}`,
  ],
  [
    "a nested pair that returns other values",
    _wrap({
      loop: "for (let i = 0; i < items.length; i++) { for (let j = i + 1; j < items.length; j++) { if (isPair(i, j)) { return [j, i]; } } }",
      after: "return undefined;",
    }),
  ],
  [
    "a nested pair whose inner walk starts at zero",
    _wrap({
      loop: "for (let i = 0; i < items.length; i++) { for (let j = 0; j < items.length; j++) { if (isPair(i, j)) { return [i, j]; } } }",
      after: "return undefined;",
    }),
  ],
])("does not report a loop with %s", (_label, source) => {
  expect(_getReports(source)).toEqual([]);
});

it("reports a loop whose push sits inside a nested callback", () => {
  const source = _wrap({
    loop: "for (const item of items) { const run = () => { list.push(item); }; if (run) { return true; } }",
    after: "return false;",
  });
  expect(_getReports(source)).toEqual([
    `1: ${_buildExpectedMessage({ kind: FOR_OF, method: SOME })}`,
  ]);
});

it("is not suppressed by a collection-loops disable", () => {
  const bothRules: Linter.Config[] = [
    {
      /* oxlint-disable-next-line avandar/no-double-assertion --
         the plugin is typed by @oxlint/plugins, which the ESLint Linter
         config types do not accept, so the test passes it through the
         ESLint Plugin shape */
      plugins: { avandar: plugin as unknown as ESLint.Plugin },
      rules: {
        "avandar/collection-loops": "error" as const,
        "avandar/early-exit-loops": "error" as const,
      },
    },
  ];
  const source = [
    "function search(items) {",
    "  // eslint-disable-next-line avandar/collection-loops -- Early exit",
    "  for (const item of items) { if (isMatch(item)) { return true; } }",
    "  return false;",
    "}",
  ].join("\n");
  const reports = LinterInstance.verify(source, bothRules).map(
    ({ line, ruleId }) => {
      return `${line}: ${ruleId}`;
    },
  );
  expect(reports).toEqual(["3: avandar/early-exit-loops"]);
});
