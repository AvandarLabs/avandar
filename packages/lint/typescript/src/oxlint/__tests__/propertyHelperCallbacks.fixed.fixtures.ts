import { createPropertyHelperFixture } from "./propertyHelperCallbacks.fixtures";
import type { PropertyHelperFixture } from "./propertyHelperCallbacks.fixtures";

type InlineCase = Readonly<{
  name: string;
  method: string;
  callback: string;
  helperCall: string;
  setup?: string;
  reportOnly?: boolean;
}>;

const OPERATOR_CASES: readonly InlineCase[] = [
  ["===", "Eq", "Eq"],
  ["!==", "NotEq", "NotEq"],
  [">", "Gt", "Lt"],
  [">=", "Gte", "Lte"],
  ["<", "Lt", "Gt"],
  ["<=", "Lte", "Gte"],
].flatMap(([operator, suffix, flippedSuffix]) => {
  return [
    {
      name: `value${suffix}`,
      method: "filter",
      callback: `(row) => { return row ${operator} 1; }`,
      helperCall: `val${suffix}(1)`,
    },
    {
      name: `property${suffix}`,
      method: "filter",
      callback: `(row) => row.count ${operator} 1`,
      helperCall: `prop${suffix}("count", 1)`,
    },
    {
      name: `flippedValue${suffix}`,
      method: "filter",
      callback: `(row) => 1 ${operator} row`,
      helperCall: `val${flippedSuffix}(1)`,
    },
  ];
});

const METHOD_CASES: readonly InlineCase[] = [
  "filter",
  "find",
  "findIndex",
  "findLast",
  "findLastIndex",
  "some",
  "every",
].map((method) => {
  return {
    name: `method_${method}`,
    method,
    callback: "function (row) { return row.id === 1; }",
    helperCall: 'propEq("id", 1)',
  };
});

const SHAPE_CASES: readonly InlineCase[] = [
  {
    name: "mapRead",
    method: "map",
    callback: "(row) => { return row.id; }",
    helperCall: 'prop("id")',
  },
  {
    name: "flatMapRead",
    method: "flatMap",
    callback: "(row) => row.items",
    helperCall: 'prop("items")',
  },
  {
    name: "destructuredRead",
    method: "map",
    callback: "({ id }) => id",
    helperCall: 'prop("id")',
  },
  {
    name: "destructuredRename",
    method: "find",
    callback: "({ id: rowId }) => rowId === 1",
    helperCall: 'propEq("id", 1)',
  },
  {
    name: "destructuredDottedOrder",
    method: "some",
    callback: "({ meta: { level } }) => level > 1",
    helperCall: 'propGt("meta.level", 1)',
    reportOnly: true,
  },
  {
    name: "dottedOrder",
    method: "some",
    callback: "(row) => row.meta.level > 1",
    helperCall: 'propGt("meta.level", 1)',
    reportOnly: true,
  },
];

const OPERAND_CASES: readonly InlineCase[] = [
  { name: "negative", operand: "-1" },
  { name: "string", operand: '"open"' },
  { name: "template", operand: "`open`" },
  { name: "bigint", operand: "10n" },
  { name: "boolean", operand: "true" },
  { name: "const", operand: "limit", setup: "const limit = read();" },
  { name: "stableLet", operand: "limit", setup: "let limit = read();" },
  { name: "import", operand: "read", reportOnly: true },
  { name: "parameter", operand: "input" },
].map(({ name, operand, setup, reportOnly }) => {
  return {
    name: `operand_${name}`,
    method: "some",
    callback: `(row) => row.id === ${operand}`,
    helperCall: `propEq("id", ${operand})`,
    setup,
    reportOnly,
  };
});

const CASE_FIXTURES: readonly PropertyHelperFixture[] = [
  ...OPERATOR_CASES,
  ...METHOD_CASES,
  ...SHAPE_CASES,
  ...OPERAND_CASES,
].map(({ name, method, callback, helperCall, setup = "", reportOnly }) => {
  const helper = helperCall.slice(0, helperCall.indexOf("("));
  const buildLines = (argument: string) => {
    return [
      `import { ${helper} } from "@avandar/utils";`,
      'import { read, rows } from "./rows";',
      "export function check(input: number) {",
      `  ${setup}`,
      `  return rows?.${method}(${argument});`,
      "}",
    ];
  };
  return createPropertyHelperFixture({
    path: `src/cases/${name}.ts`,
    lines: buildLines(callback),
    reports: [{ line: 5, method, helperCall }],
    ...(reportOnly ? {} : { fixedLines: buildLines(helperCall) }),
  });
});

/** Callbacks the rule reports and `--fix` replaces, one shape per file. */
export const PROPERTY_HELPER_FIXED_FIXTURES: readonly PropertyHelperFixture[] =
  [
    ...CASE_FIXTURES,
    createPropertyHelperFixture({
      path: "src/versions.ts",
      lines: [
        'import { versions } from "./versions";',
        "",
        "export const hasRelease = versions.some((version) => {",
        "  return version > 0;",
        "});",
        "export const isValid = versions.every((version) => {",
        "  return version >= 0;",
        "});",
      ],
      reports: [
        { line: 3, method: "some", helperCall: "valGt(0)" },
        { line: 6, method: "every", helperCall: "valGte(0)" },
      ],
      fixedLines: [
        'import { versions } from "./versions";',
        'import { valGt, valGte } from "@avandar/utils";',
        "",
        "export const hasRelease = versions.some(valGt(0));",
        "export const isValid = versions.every(valGte(0));",
      ],
      // One edit fixes both, and Oxlint still lists the report it skipped.
      reportsAfterFix: [{ line: 6, method: "every", helperCall: "valGte(0)" }],
    }),
    createPropertyHelperFixture({
      path: "src/cases/detachedSameNameOtherScope.ts",
      lines: [
        'import { prop } from "@avandar/utils";',
        "const read = () => [{ id: 1 }].map((x) => x.id);",
        "page.evaluate(read as () => number[]);",
        "export function run() {",
        "  const read = () => [{ id: 1 }].map((x) => x.id);",
        "  return read();",
        "}",
      ],
      reports: [{ line: 5, method: "map", helperCall: 'prop("id")' }],
      fixedLines: [
        'import { prop } from "@avandar/utils";',
        "const read = () => [{ id: 1 }].map((x) => x.id);",
        "page.evaluate(read as () => number[]);",
        "export function run() {",
        '  const read = () => [{ id: 1 }].map(prop("id"));',
        "  return read();",
        "}",
      ],
    }),
    createPropertyHelperFixture({
      path: "src/cases/priorConstBeforeFunction.ts",
      lines: [
        'import { valGt } from "@avandar/utils";',
        "const limit = 2;",
        "export function check(xs: number[]) {",
        "  return xs.some((x) => x > limit);",
        "}",
      ],
      reports: [{ line: 4, method: "some", helperCall: "valGt(limit)" }],
      fixedLines: [
        'import { valGt } from "@avandar/utils";',
        "const limit = 2;",
        "export function check(xs: number[]) {",
        "  return xs.some(valGt(limit));",
        "}",
      ],
    }),
    createPropertyHelperFixture({
      path: "src/cases/earlierDefaultParameter.ts",
      lines: [
        'import { valGt } from "@avandar/utils";',
        "export function check(",
        "  limit = 1,",
        "  xs: number[] = [],",
        "  hit = xs.some((x) => x > limit),",
        ") {",
        "  return hit;",
        "}",
      ],
      reports: [{ line: 5, method: "some", helperCall: "valGt(limit)" }],
      fixedLines: [
        'import { valGt } from "@avandar/utils";',
        "export function check(",
        "  limit = 1,",
        "  xs: number[] = [],",
        "  hit = xs.some(valGt(limit)),",
        ") {",
        "  return hit;",
        "}",
      ],
    }),
    createPropertyHelperFixture({
      path: "src/cases/forOfConst.ts",
      lines: [
        'import { valGt } from "@avandar/utils";',
        "export function loop() {",
        "  const results: boolean[] = [];",
        "  for (const limit of [1, 2]) {",
        "    results.push([2, 3].some((x) => x > limit));",
        "  }",
        "  return results;",
        "}",
      ],
      reports: [{ line: 5, method: "some", helperCall: "valGt(limit)" }],
      fixedLines: [
        'import { valGt } from "@avandar/utils";',
        "export function loop() {",
        "  const results: boolean[] = [];",
        "  for (const limit of [1, 2]) {",
        "    results.push([2, 3].some(valGt(limit)));",
        "  }",
        "  return results;",
        "}",
      ],
    }),
    createPropertyHelperFixture({
      path: "src/cases/varBeforeHoistedCall.ts",
      lines: [
        'import { valGt } from "@avandar/utils";',
        "var limit = 2;",
        "export const found = pick([1, 2, 3]);",
        "function pick(xs: number[]) {",
        "  return xs.values().filter((x) => x > limit);",
        "}",
      ],
      reports: [{ line: 5, method: "filter", helperCall: "valGt(limit)" }],
      fixedLines: [
        'import { valGt } from "@avandar/utils";',
        "var limit = 2;",
        "export const found = pick([1, 2, 3]);",
        "function pick(xs: number[]) {",
        "  return xs.values().filter(valGt(limit));",
        "}",
      ],
    }),
    createPropertyHelperFixture({
      path: "src/cases/switchSameClause.ts",
      lines: [
        'import { valGt } from "@avandar/utils";',
        "export function check(kind: number, xs: number[]) {",
        "  switch (kind) {",
        "    case 1:",
        "      const limit = 1;",
        "      return xs.some((x) => x > limit);",
        "    default:",
        "      return false;",
        "  }",
        "}",
      ],
      reports: [{ line: 6, method: "some", helperCall: "valGt(limit)" }],
      fixedLines: [
        'import { valGt } from "@avandar/utils";',
        "export function check(kind: number, xs: number[]) {",
        "  switch (kind) {",
        "    case 1:",
        "      const limit = 1;",
        "      return xs.some(valGt(limit));",
        "    default:",
        "      return false;",
        "  }",
        "}",
      ],
    }),
    createPropertyHelperFixture({
      path: "src/cases/switchSiblingVar.ts",
      lines: [
        'import { valGt } from "@avandar/utils";',
        "export function check(kind: number, xs: number[]) {",
        "  switch (kind) {",
        "    case 1:",
        "      var limit = 1;",
        "      return true;",
        "    default:",
        "      return xs.some((x) => x > limit);",
        "  }",
        "}",
      ],
      reports: [{ line: 8, method: "some", helperCall: "valGt(limit)" }],
      fixedLines: [
        'import { valGt } from "@avandar/utils";',
        "export function check(kind: number, xs: number[]) {",
        "  switch (kind) {",
        "    case 1:",
        "      var limit = 1;",
        "      return true;",
        "    default:",
        "      return xs.some(valGt(limit));",
        "  }",
        "}",
      ],
    }),
    createPropertyHelperFixture({
      path: "src/cases/doMockFactoryHelper.ts",
      lines: [
        'import { prop } from "@avandar/utils";',
        'vi.doMock("./rows", () => ({ ids: list() }));',
        "function list() {",
        "  return [{ id: 1 }].map((x) => x.id);",
        "}",
      ],
      reports: [{ line: 4, method: "map", helperCall: 'prop("id")' }],
      fixedLines: [
        'import { prop } from "@avandar/utils";',
        'vi.doMock("./rows", () => ({ ids: list() }));',
        "function list() {",
        '  return [{ id: 1 }].map(prop("id"));',
        "}",
      ],
    }),
    createPropertyHelperFixture({
      path: "src/cases/helperNoMockReaches.ts",
      lines: [
        'import { prop } from "@avandar/utils";',
        'vi.mock("./rows", () => ({ ids: [] }));',
        "function list() {",
        "  return [{ id: 1 }].map((x) => x.id);",
        "}",
      ],
      reports: [{ line: 4, method: "map", helperCall: 'prop("id")' }],
      fixedLines: [
        'import { prop } from "@avandar/utils";',
        'vi.mock("./rows", () => ({ ids: [] }));',
        "function list() {",
        '  return [{ id: 1 }].map(prop("id"));',
        "}",
      ],
    }),
    createPropertyHelperFixture({
      path: "src/cases/mockInsideFunction.ts",
      lines: [
        'import { prop } from "@avandar/utils";',
        "export function setup(ids: number[]) {",
        '  vi.mock("./rows", () => ({ ids }));',
        "  return [{ id: 1 }].map((x) => x.id);",
        "}",
      ],
      reports: [{ line: 4, method: "map", helperCall: 'prop("id")' }],
      fixedLines: [
        'import { prop } from "@avandar/utils";',
        "export function setup(ids: number[]) {",
        '  vi.mock("./rows", () => ({ ids }));',
        '  return [{ id: 1 }].map(prop("id"));',
        "}",
      ],
    }),
  ];
