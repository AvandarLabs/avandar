import { createPropertyHelperFixture } from "./propertyHelperCallbacks.fixtures";
import type { PropertyHelperFixture } from "./propertyHelperCallbacks.fixtures";

const STATEMENTS: Readonly<Record<string, string>> = {
  // The callback is not a plain one-parameter read or comparison.
  parameterType: "rows.map((row: Row) => row.id);",
  returnType: "rows.map((row): string => row.id);",
  typeParameters: "rows.map(<T>(row) => row.id);",
  asyncCallback: "rows.map(async (row) => row.id);",
  generatorCallback: "rows.map(function* (row) { return row.id; });",
  namedCallback: "rows.map(function getId(row) { return row.id; });",
  secondParameter: "rows.map((row, index) => row.id);",
  extraStatement: "rows.map((row) => { log(row); return row.id; });",
  statementAfterReturn: "rows.map((row) => { return row.id; log(row); });",
  noReturnValue: "rows.map((row) => { return; });",
  thisArgument: "rows.map((row) => row.id, context);",
  defaultParameter: "rows.map((row = fallback) => row.id);",
  defaultProperty: "rows.map(({ id = 1 }) => id);",
  restProperty: "rows.map(({ ...rest }) => rest.id);",
  twoProperties: "rows.map(({ id, name }) => id);",
  computedProperty: "rows.map(({ [key]: id }) => id);",
  computedRead: "rows.map((row) => row[key]);",
  optionalRead: "rows.map((row) => row?.id);",
  nonNullRead: "rows.map((row) => row.owner!.id);",
  otherObject: "rows.map((row) => other.id);",
  wholeItem: "rows.map((row) => row);",
  privateRead:
    "class Rows { #id = 1; list() { return rows.map((row) => row.#id); } }",
  privateMethod:
    "class Box { #map(fn: (row: { id: number }) => number) { return fn({ id: 1 }); } run() { return this.#map((row) => row.id); } }",
  computedMethod: "rows[map]((row) => row.id);",
  otherMethod: "rows.reduce((row) => row.id);",
  // The helper would mean something else.
  looseEquality: "rows.filter((row) => row.id == 1);",
  arithmetic: "rows.filter((row) => row.id + 1);",
  comparisonInMap: "rows.map((row) => row.id === 1);",
  truthinessRead: "rows.filter((row) => row.id);",
  lengthRead: "rows.map((row) => row.length);",
  lengthComparison: "rows.filter((row) => row.length > 0);",
  protoRead: "rows.map((row) => row.__proto__);",
  dottedRead: "rows.map((row) => row.owner.id);",
  dottedEquality: "rows.filter((row) => row.owner.id === 1);",
  // The operand could differ between items, or needs its own guard.
  memberOperand: "rows.filter((row) => row.id === settings.id);",
  callOperand: "rows.filter((row) => row.id === read());",
  templateOperand: "rows.filter((row) => row.id === `${read()}`);",
  voidOperand: "rows.filter((row) => row.id === void 0);",
  regexOperand: "rows.filter((row) => row.id === /a/);",
  nullOperand: "rows.filter((row) => row.id === null);",
  undefinedOperand: "rows.filter((row) => row.id === undefined);",
  ownOperand: "rows.filter((row) => row.id === row);",
  bothSides: "rows.filter((row) => row.id > row.limit);",
  functionOperand: "function same() {} rows.filter((row) => row === same);",
  reassignedLet: "let id = 1; id = 2; rows.filter((row) => row.id === id);",
  reassignedParameter:
    "function pick(id) { id += 1; return rows.filter((row) => row.id === id); }",
  forOfVar:
    "export function loop() { const iters = []; for (var limit of [1, 2]) { iters.push([2, 3].values().filter((x) => x > limit)); } return iters; }",
  forInVar:
    'export function loop(obj: Record<string, number>) { for (var key in obj) { ["a"].values().filter((x) => x > key); } }',
  whileVar:
    "export function loop(flag: boolean) { while (flag) { var limit = 1; [2, 3].values().filter((x) => x > limit); } }",
  laterConst: "rows.filter((row) => row.id === id); const id = 1;",
  laterOuterConst:
    "export function check(xs: number[]) { const has = () => xs.some((x) => x > limit); const result = has(); const limit = 2; return result; }",
  hoistedBeforeConst:
    "export const found = has([]); const limit = 1; function has(xs: number[]) { return xs.some((x) => x > limit); }",
  hoistedTransitiveBeforeConst:
    "export const found = a([]); const limit = 1; function a(xs: number[]) { return b(xs); } function b(xs: number[]) { return xs.some((x) => x > limit); }",
  varHoistedLazyIterator:
    "export function list(xs: number[]) { const kept = pick(); var limit = 1; function pick() { return xs.values().filter((x) => x > limit); } return [...kept]; }",
  switchSiblingConst:
    "export function check(kind: number, xs: number[]) { switch (kind) { case 1: const limit = 1; return true; default: return xs.some((x) => x > limit); } }",
  switchSiblingHoisted:
    "export function check(kind: number, xs: number[]) { switch (kind) { case 1: const limit = 1; function has() { return xs.some((x) => x > limit); } return has(); default: return has(); } }",
  laterDefaultParameter:
    "export function f(xs: number[], hit = xs.some((x) => x > limit), limit = 1) { return hit; }",
  selfDefaultParameter:
    "export function f(xs: number[], limit = xs.some((x) => x > limit)) { return limit; }",
  ownDeclaration: "const match = rows.find((row) => row === match);",
  // An imported helper does not exist where this code runs.
  pageCallback: "page.evaluate(() => rows.map((row) => row.id));",
  pageFunction:
    "function readIds() { return rows.map((row) => row.id); } page.evaluate(readIds);",
  pageVariable:
    "const readIds = () => rows.map((row) => row.id); page.addInitScript(readIds);",
  pageAsExpression:
    "const read = () => [{ id: 1 }].map((x) => x.id); page.evaluate(read as () => number[]);",
  pageSatisfiesInit:
    "const read = (() => [{ id: 1 }].map((x) => x.id)) satisfies () => number[]; page.evaluate(read);",
  pageLocalAlias:
    "const read = () => [{ id: 1 }].map((x) => x.id); const alias = read; page.evaluate(alias);",
  mockFactory: 'vi.mock("./rows", () => rows.map((row) => row.id));',
  hoistedMock: "vi.hoisted(() => rows.map((row) => row.id));",
  hoistedNamedFactory:
    "function factory() { return [{ id: 1 }].map((x) => x.id); } vi.hoisted(factory);",
  mockNamedFactory:
    'function factory() { return [{ id: 1 }].map((x) => x.id); } vi.mock("./rows", factory);',
  hoistedFactoryHelper:
    "vi.hoisted(() => list()); function list() { return [{ id: 1 }].map((x) => x.id); }",
  mockFactoryHelper:
    'vi.mock("./rows", () => ({ ids: list() })); function list() { return [{ id: 1 }].map((x) => x.id); }',
  mockFactoryNestedHelpers:
    'vi.mock("./rows", () => ({ ids: list() })); function list() { return read(); } function read() { return list.length ? [] : [{ id: 1 }].map((x) => x.id); }',
  mockFactoryCall:
    'vi.mock("./rows", build()); function build() { return () => [{ id: 1 }].map((x) => x.id); }',
  doMockNamedFactory:
    'function factory() { return [{ id: 1 }].map((x) => x.id); } vi.doMock("./rows", factory);',
};

type FixtureList = readonly PropertyHelperFixture[];

/** Callbacks the rule must leave alone, one per file and per guard. */
export const PROPERTY_HELPER_UNREPORTED_FIXTURES: FixtureList = [
  ...Object.entries(STATEMENTS).map(([name, statement]) => {
    return createPropertyHelperFixture({
      path: `src/unreported/${name}.ts`,
      lines: ['import { settings } from "./settings";', statement],
    });
  }),
  createPropertyHelperFixture({
    path: "src/unreported/javascript.js",
    lines: ["export const ids = rows.map((row) => row.id);"],
  }),
];
