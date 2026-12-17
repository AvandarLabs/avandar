import {
  buildFivePropertyReports,
  FIVE_PROPERTY_TYPE,
} from "./nameLargeInlineObjectType.fixtures";
import { makeSourceFromLines } from "./OxlintRuleTestHelpers";
import type { InlineObjectFixture } from "./nameLargeInlineObjectType.fixtures";
import type { RuleFixture } from "./OxlintRuleTestHelpers";

const VALUE = '{ id: "1", name: "a", age: 1, tags: [], isAdmin: false }';

/** Builds a fixture that is reported once per line and left as written. */
function _createManualFixture(
  options: Readonly<{
    path: string;
    lines: readonly string[];
    at: readonly number[];
  }>,
): RuleFixture {
  return {
    path: options.path,
    source: makeSourceFromLines(options.lines),
    reports: buildFivePropertyReports(options.at),
  };
}

const NAMING_FIXTURES: readonly RuleFixture[] = [
  _createManualFixture({
    path: "src/conflictingBinding.ts",
    lines: [
      "type SaveOptions = never;",
      `export function save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
    ],
    at: [2],
  }),
  _createManualFixture({
    path: "src/unresolvedReference.ts",
    lines: [
      "export type Existing = \\u0053aveOptions;",
      `export function save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
    ],
    at: [2],
  }),
  _createManualFixture({
    path: "src/shadowing.ts",
    lines: [
      `export function save(options: ${FIVE_PROPERTY_TYPE}): void {`,
      "  type SaveOptions = never;",
      "}",
    ],
    at: [1],
  }),
  _createManualFixture({
    path: "src/duplicateParameters.ts",
    lines: [
      `export function save(first: ${FIVE_PROPERTY_TYPE}, second: ${FIVE_PROPERTY_TYPE}): void {}`,
    ],
    at: [1, 1],
  }),
  _createManualFixture({
    path: "src/duplicateFunctions.ts",
    lines: [
      `function _save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
      `export function save(options: ${FIVE_PROPERTY_TYPE}): void {`,
      "  _save(options);",
      "}",
    ],
    at: [1, 2],
  }),
  _createManualFixture({
    path: "src/twoComponents.tsx",
    lines: [
      `export function Title(props: ${FIVE_PROPERTY_TYPE}) {`,
      "  return <h2>{props.name}</h2>;",
      "}",
      `export function Card(props: ${FIVE_PROPERTY_TYPE}) {`,
      "  return <Title {...props} />;",
      "}",
    ],
    at: [1, 4],
  }),
  _createManualFixture({
    path: "src/componentSecondParameter.tsx",
    lines: [
      `export function Field(props: { label: string }, ref: ${FIVE_PROPERTY_TYPE}) {`,
      "  return <input aria-label={props.label} data-ref={ref.id} />;",
      "}",
    ],
    at: [1],
  }),
  _createManualFixture({
    path: "src/pascalCaseFunction.ts",
    lines: [`export function Person(props: ${FIVE_PROPERTY_TYPE}): void {}`],
    at: [1],
  }),
  _createManualFixture({
    path: "src/unconventionalName.ts",
    lines: [
      `export function save_person(options: ${FIVE_PROPERTY_TYPE}): void {}`,
    ],
    at: [1],
  }),
  _createManualFixture({
    path: "src/anonymousDefault.ts",
    lines: [
      `export default function (options: ${FIVE_PROPERTY_TYPE}): void {}`,
    ],
    at: [1],
  }),
];

const MEANING_FIXTURES: readonly RuleFixture[] = [
  _createManualFixture({
    path: "src/valueCapture.ts",
    lines: [
      "export function save(id: string): { a: typeof id; b: string; c: string; d: string; e: string } {",
      '  return { a: id, b: "", c: "", d: "", e: "" };',
      "}",
    ],
    at: [1],
  }),
  _createManualFixture({
    path: "src/loopCapture.ts",
    lines: [
      "for (let index = 0, read = (options: { at: typeof index; b: string; c: string; d: string; e: string }): void => {}; index < 1; index += 1) {",
      '  read({ at: index, b: "", c: "", d: "", e: "" });',
      "}",
      "export {};",
    ],
    at: [1],
  }),
  _createManualFixture({
    path: "src/infer.ts",
    lines: [
      "export function save(): unknown extends { a: infer A; b: string; c: string; d: string; e: string } ? A : never {",
      '  throw new Error("missing");',
      "}",
    ],
    at: [1],
  }),
  _createManualFixture({
    path: "src/script.ts",
    lines: [`function save(options: ${FIVE_PROPERTY_TYPE}): void {}`],
    at: [1],
  }),
];

const DIRECTIVE_FIXTURES: readonly RuleFixture[] = [
  _createManualFixture({
    path: "src/directive.ts",
    lines: [
      "// @ts-expect-error intentionally malformed",
      `export function save(options: ${FIVE_PROPERTY_TYPE}): Missing {}`,
    ],
    at: [2],
  }),
  _createManualFixture({
    path: "src/trailingDirective.ts",
    lines: [
      "export const isReady = true; // @ts-expect-error intentionally malformed",
      "export function save(",
      `  options: ${FIVE_PROPERTY_TYPE},`,
      "): Missing {}",
    ],
    at: [3],
  }),
  _createManualFixture({
    path: "src/regionDirectiveInside.ts",
    lines: [
      "export function save(options: {",
      "  /* oxlint-disable no-console */",
      "  a: string; b: string; c: string; d: string; e: string;",
      "}): void {}",
    ],
    at: [1],
  }),
];

const UNNAMED_SITE_FIXTURES: readonly RuleFixture[] = [
  _createManualFixture({
    path: "src/variable.ts",
    lines: [`export const person: ${FIVE_PROPERTY_TYPE} = ${VALUE};`],
    at: [1],
  }),
  _createManualFixture({
    path: "src/arrayParameter.ts",
    lines: [`export function save(people: ${FIVE_PROPERTY_TYPE}[]): void {}`],
    at: [1],
  }),
  _createManualFixture({
    path: "src/otherParameterTypes.ts",
    lines: [
      `export function wait(options: Promise<${FIVE_PROPERTY_TYPE}>): void {}`,
      `export function pick(options: ${FIVE_PROPERTY_TYPE} | string): void {}`,
      `export function bind(this: ${FIVE_PROPERTY_TYPE}): void {}`,
    ],
    at: [1, 2, 3],
  }),
  _createManualFixture({
    path: "src/separatedOverloads.ts",
    lines: [
      "export function save(options: unknown): void;",
      "export const isReady = true;",
      `export function save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
    ],
    at: [3],
  }),
  _createManualFixture({
    path: "src/callbacks.ts",
    lines: [
      "declare function wrap<T>(callback: T): T;",
      `export const save = wrap((options: ${FIVE_PROPERTY_TYPE}): void => {});`,
      "export function run(items: unknown[]): void {",
      `  items.forEach((item: ${FIVE_PROPERTY_TYPE}) => {});`,
      "}",
    ],
    at: [2, 4],
  }),
  _createManualFixture({
    path: "src/objectMethod.ts",
    lines: [
      "export const api = {",
      `  save(options: ${FIVE_PROPERTY_TYPE}): void {},`,
      "};",
    ],
    at: [2],
  }),
  _createManualFixture({
    path: "src/classMethod.ts",
    lines: [
      "export class Uploader {",
      `  send(options: ${FIVE_PROPERTY_TYPE}): void {}`,
      "}",
    ],
    at: [2],
  }),
  _createManualFixture({
    path: "src/assertions.ts",
    lines: [
      "declare const input: unknown;",
      `export const cast = input as ${FIVE_PROPERTY_TYPE};`,
      `export const checked = ${VALUE} satisfies ${FIVE_PROPERTY_TYPE};`,
    ],
    at: [2, 3],
  }),
  _createManualFixture({
    path: "src/typeArgument.ts",
    lines: [
      "declare function create<T>(): T;",
      `export const created = create<${FIVE_PROPERTY_TYPE}>();`,
    ],
    at: [2],
  }),
  _createManualFixture({
    path: "src/functionTypeAnnotation.ts",
    lines: [
      `export const handle: (event: ${FIVE_PROPERTY_TYPE}) => void = () => {};`,
    ],
    at: [1],
  }),
  _createManualFixture({
    path: "src/nestedInSmall.ts",
    lines: [
      `export function save(options: { nested: ${FIVE_PROPERTY_TYPE} }): void {}`,
    ],
    at: [1],
  }),
  _createManualFixture({
    path: "src/typeConstraint.ts",
    lines: [
      `export function save<T extends ${FIVE_PROPERTY_TYPE}>(value: T): T {`,
      "  return value;",
      "}",
    ],
    at: [1],
  }),
];

const ACCEPTED_FIXTURES: readonly RuleFixture[] = [
  {
    path: "src/threeProperties.ts",
    source: makeSourceFromLines([
      "export function save(options: { id: string; name: string; age: number }): void {}",
    ]),
    reports: [],
  },
  {
    path: "src/fourProperties.ts",
    source: makeSourceFromLines([
      "export function save(",
      "  options: { id: string; name: string; age: number; tags: string[] },",
      "): void {}",
    ]),
    reports: [],
  },
  {
    path: "src/indexSignature.ts",
    source: makeSourceFromLines([
      "export function save(",
      "  options: { a: string; b: string; c: string; d: string; [key: string]: string },",
      "): void {}",
    ]),
    reports: [],
  },
  {
    path: "src/namedTypes.ts",
    source: makeSourceFromLines([
      `export type Person = ${FIVE_PROPERTY_TYPE};`,
      `export type Wrapped = Readonly<${FIVE_PROPERTY_TYPE}>;`,
      `export type Outer = { inner: ${FIVE_PROPERTY_TYPE} };`,
      `export type Event = ${FIVE_PROPERTY_TYPE} | { kind: "b" };`,
      `export type Handler = (event: ${FIVE_PROPERTY_TYPE}) => void;`,
      `export interface Holder { value: ${FIVE_PROPERTY_TYPE} }`,
      "export function local(): void {",
      `  type Local = ${FIVE_PROPERTY_TYPE};`,
      "  console.log({} as Local);",
      "}",
    ]),
    reports: [],
  },
  {
    path: "src/declared.ts",
    source: makeSourceFromLines([
      `export declare function external(options: ${FIVE_PROPERTY_TYPE}): void;`,
      `export declare const settings: ${FIVE_PROPERTY_TYPE};`,
      'declare module "external" {',
      `  export function inner(options: ${FIVE_PROPERTY_TYPE}): void;`,
      "}",
    ]),
    reports: [],
  },
  {
    path: "src/declaredClass.ts",
    source: makeSourceFromLines([
      "export declare class Uploader {",
      `  send(options: ${FIVE_PROPERTY_TYPE}): void;`,
      `  config: ${FIVE_PROPERTY_TYPE};`,
      "}",
    ]),
    reports: [],
  },
  {
    path: "src/declarations.d.ts",
    source: makeSourceFromLines([
      `export function save(options: ${FIVE_PROPERTY_TYPE}): void;`,
    ]),
    reports: [],
  },
];

/**
 * Fixtures that `--fix` leaves as written: reported sites that need a
 * person's judgement or cannot move without changing meaning, and accepted
 * sources that are not reported at all.
 */
export const INLINE_TYPE_MANUAL_FIXTURES: readonly InlineObjectFixture[] = [
  ...NAMING_FIXTURES,
  ...MEANING_FIXTURES,
  ...DIRECTIVE_FIXTURES,
  ...UNNAMED_SITE_FIXTURES,
  ...ACCEPTED_FIXTURES,
];
