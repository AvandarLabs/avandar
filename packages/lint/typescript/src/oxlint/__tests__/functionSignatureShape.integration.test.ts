import {
  describeRuleFixtures,
  makeSourceFromLines,
} from "./OxlintRuleTestHelpers";
import type { RuleFixture } from "./OxlintRuleTestHelpers";

const PAGE: string =
  "See packages/lint/docs/rules/function-signature-shape.md.";

function _buildPositionalReport(
  options: Readonly<{ line: number; name: string; parameterCount: number }>,
): string {
  return [
    `${options.line}: avlint-ts-032: Pass two or more inputs as one options`,
    `object. \`${options.name}\` takes ${options.parameterCount} positional parameters,`,
    "and every call to it is in this file. Take one object, destructured or",
    "named `options`, `params` or `config`, and update the calls in this",
    `file. ${PAGE}`,
  ].join(" ");
}

function _buildSinglePropertyReport(
  options: Readonly<{ line: number; name: string }>,
): string {
  return [
    `${options.line}: avlint-ts-032: Pass a single input as a plain`,
    "parameter, not wrapped in an object. Every call to",
    `\`${options.name}\` wraps one value in an object literal. Take that value`,
    `as the only parameter and pass it directly at each call in this file. ${PAGE}`,
  ].join(" ");
}

function _buildNounReport(
  options: Readonly<{ line: number; name: string }>,
): string {
  return [
    `${options.line}: avlint-ts-032: Name an options object parameter`,
    "`options`, `params` or `config`. This options object parameter is named",
    `\`${options.name}\`. Rename it to whichever of \`options\`, \`params\` or`,
    `\`config\` fits the function. ${PAGE}`,
  ].join(" ");
}

function _buildAliasReport(
  options: Readonly<{ line: number; name: string }>,
): string {
  return [
    `${options.line}: avlint-ts-032: Write a small options type inline unless`,
    `it is reused. \`${options.name}\` has fewer than five properties and only`,
    "one parameter annotation uses it. Inline its object type in that",
    `parameter's annotation and delete the alias. ${PAGE}`,
  ].join(" ");
}

const POSITIONAL_FIXTURES: readonly RuleFixture[] = [
  {
    path: "src/positional/declaration.ts",
    source: makeSourceFromLines([
      "function _clamp(value: number, max: number): number {",
      "  return Math.min(value, max);",
      "}",
      "",
      "export const clamped = _clamp(1, 2);",
    ]),
    reports: [
      _buildPositionalReport({ line: 1, name: "_clamp", parameterCount: 2 }),
    ],
  },
  {
    path: "src/positional/arrow.ts",
    source: makeSourceFromLines([
      "const _join = (left: string, right: string, separator: string): string => {",
      "  return [left, right].join(separator);",
      "};",
      "",
      'export const joined = _join("a", "b", "-");',
    ]),
    reports: [
      _buildPositionalReport({ line: 1, name: "_join", parameterCount: 3 }),
    ],
  },
  {
    path: "src/positional/nested.ts",
    source: makeSourceFromLines([
      "export function total(): number {",
      "  const add = (left: number, right: number): number => {",
      "    return left + right;",
      "  };",
      "  return add(1, 2);",
      "}",
    ]),
    reports: [
      _buildPositionalReport({ line: 2, name: "add", parameterCount: 2 }),
    ],
  },
  {
    path: "src/positional/recursive.ts",
    source: makeSourceFromLines([
      "function _countDown(value: number, steps: number): number {",
      "  return value === 0 ? steps : _countDown(value - 1, steps + 1);",
      "}",
      "",
      "export const steps = _countDown(3, 0);",
    ]),
    reports: [
      _buildPositionalReport({
        line: 1,
        name: "_countDown",
        parameterCount: 2,
      }),
    ],
  },
  {
    path: "src/positional/plain.js",
    source: makeSourceFromLines([
      "function _clamp(value, max) {",
      "  return Math.min(value, max);",
      "}",
      "",
      "export const clamped = _clamp(1, 2);",
    ]),
    reports: [
      _buildPositionalReport({ line: 1, name: "_clamp", parameterCount: 2 }),
    ],
  },
  {
    path: "src/positional/exported.ts",
    source: makeSourceFromLines([
      "export function clamp(value: number, max: number): number {",
      "  return Math.min(value, max);",
      "}",
      "",
      "export const clamped = clamp(1, 2);",
    ]),
    reports: [],
  },
  {
    path: "src/positional/callback.ts",
    source: makeSourceFromLines([
      "function _compare(left: number, right: number): number {",
      "  return left - right;",
      "}",
      "",
      "export const sorted = [3, 1].sort(_compare);",
      "export const first = _compare(1, 2);",
    ]),
    reports: [],
  },
  {
    path: "src/positional/variadic.ts",
    source: makeSourceFromLines([
      "function _log(label: string, ...values: unknown[]): void {",
      "  console.log(label, values);",
      "}",
      "",
      '_log("a", 1);',
    ]),
    reports: [],
  },
  {
    path: "src/positional/thisParameter.ts",
    source: makeSourceFromLines([
      "function _read(this: { scale: number }, value: number): number {",
      "  return value * this.scale;",
      "}",
      "",
      "export const read = _read(1);",
    ]),
    reports: [],
  },
  {
    path: "src/positional/callbacks.ts",
    source: makeSourceFromLines([
      "export const indexed = [1, 2].map((value, index) => {",
      "  return value * index;",
      "});",
    ]),
    reports: [],
  },
];

const SINGLE_PROPERTY_FIXTURES: readonly RuleFixture[] = [
  {
    path: "src/singleProperty/destructured.ts",
    source: makeSourceFromLines([
      "function _greet({ name }: { name: string }): string {",
      "  return `Hello ${name}`;",
      "}",
      "",
      'export const greeting = _greet({ name: "Ada" });',
    ]),
    reports: [_buildSinglePropertyReport({ line: 1, name: "_greet" })],
  },
  {
    path: "src/singleProperty/named.ts",
    source: makeSourceFromLines([
      "function _greet(options: { name: string }): string {",
      "  return `Hello ${options.name}`;",
      "}",
      "",
      'const name = "Ada";',
      "export const greeting = _greet({ name });",
    ]),
    reports: [_buildSinglePropertyReport({ line: 1, name: "_greet" })],
  },
  {
    path: "src/singleProperty/domainValue.ts",
    source: makeSourceFromLines([
      "type User = { name: string; age: number };",
      "",
      "function _getName({ name }: User): string {",
      "  return name;",
      "}",
      "",
      'const user: User = { name: "Ada", age: 1 };',
      "export const first = _getName(user);",
      'export const second = _getName({ name: "Bo", age: 2 });',
    ]),
    reports: [],
  },
  {
    path: "src/singleProperty/spread.ts",
    source: makeSourceFromLines([
      "function _greet(options: { name: string }): string {",
      "  return options.name;",
      "}",
      "",
      'const base = { name: "Ada" };',
      "export const greeting = _greet({ ...base });",
    ]),
    reports: [],
  },
  {
    path: "src/singleProperty/exported.ts",
    source: makeSourceFromLines([
      "export function greet(options: { name: string }): string {",
      "  return options.name;",
      "}",
      "",
      'export const greeting = greet({ name: "Ada" });',
    ]),
    reports: [],
  },
];

const NOUN_FIXTURES: readonly RuleFixture[] = [
  {
    path: "src/nouns/reported.ts",
    source: makeSourceFromLines([
      "export function save(opts: { id: string; name: string }): void {",
      "  console.log(opts);",
      "}",
      "",
      "export const load = (args: Readonly<{ id: string; name: string }>): void => {",
      "  console.log(args);",
      "};",
    ]),
    reports: [
      _buildNounReport({ line: 1, name: "opts" }),
      _buildNounReport({ line: 5, name: "args" }),
    ],
  },
  {
    path: "src/nouns/accepted.ts",
    source: makeSourceFromLines([
      "type SaveConfig = { id: string; name: string };",
      "export function save(options: { id: string; name: string }): void {",
      "  console.log(options);",
      "}",
      "export function load(params: { id: string; name: string }): void {",
      "  console.log(params);",
      "}",
      "export function start(config: { id: string; name: string }): void {",
      "  console.log(config);",
      "}",
      "export function run(args: string[]): void {",
      "  console.log(args);",
      "}",
      "export function stop(cfg: SaveConfig): void {",
      "  console.log(cfg);",
      "}",
      "export function stopAll(cfg: SaveConfig): void {",
      "  console.log(cfg);",
      "}",
    ]),
    reports: [],
  },
];

const ALIAS_FIXTURES: readonly RuleFixture[] = [
  {
    path: "src/aliases/oneUse.ts",
    source: makeSourceFromLines([
      "type SaveOptions = { id: string; name: string };",
      "",
      "export function save(options: SaveOptions): void {",
      "  console.log(options);",
      "}",
    ]),
    reports: [_buildAliasReport({ line: 1, name: "SaveOptions" })],
  },
  {
    path: "src/aliases/fourProperties.ts",
    source: makeSourceFromLines([
      "type SaveOptions = { id: string; name: string; age: number; tags: string[] };",
      "",
      "export function save(options: SaveOptions): void {",
      "  console.log(options);",
      "}",
    ]),
    reports: [_buildAliasReport({ line: 1, name: "SaveOptions" })],
  },
  {
    path: "src/aliases/readonlyUse.ts",
    source: makeSourceFromLines([
      "type SaveOptions = { id: string };",
      "",
      "export function save({ id }: Readonly<SaveOptions>): void {",
      "  console.log(id);",
      "}",
    ]),
    reports: [_buildAliasReport({ line: 1, name: "SaveOptions" })],
  },
  {
    path: "src/aliases/accepted.ts",
    source: makeSourceFromLines([
      "type Large = { a: string; b: string; c: string; d: string; e: string };",
      "type Shared = { id: string };",
      "export type Exported = { id: string };",
      "type Props = { id: string };",
      "type Returned = { id: string };",
      "type Annotated = { id: string };",
      "type Id = string;",
      "type Generic<T> = { value: T };",
      "type InFunctionType = { id: string };",
      "",
      "export function useLarge(options: Large): void {",
      "  console.log(options);",
      "}",
      "export function first(options: Shared): void {",
      "  console.log(options);",
      "}",
      "export function second(options: Shared): void {",
      "  console.log(options);",
      "}",
      "export function Card(props: Props): string {",
      "  return props.id;",
      "}",
      "export function read(): Returned {",
      '  return { id: "1" };',
      "}",
      'export const annotated: Annotated = { id: "1" };',
      "export function find(id: Id): Id {",
      "  return id;",
      "}",
      "export function wrap(options: Generic<string>): string {",
      "  return options.value;",
      "}",
      "export type Handler = (options: InFunctionType) => void;",
    ]),
    reports: [],
  },
];

describeRuleFixtures({
  ruleName: "function-signature-shape",
  pageName: "function-signature-shape",
  fixtures: [
    ...POSITIONAL_FIXTURES,
    ...SINGLE_PROPERTY_FIXTURES,
    ...NOUN_FIXTURES,
    ...ALIAS_FIXTURES,
  ],
});
