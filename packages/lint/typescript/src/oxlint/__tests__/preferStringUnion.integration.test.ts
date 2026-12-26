import { describeRuleFixtures } from "./OxlintRuleTestHelpers";
import type { RuleFixture } from "./OxlintRuleTestHelpers";

function _buildReport(name: string): string {
  return [
    "1: avlint-ts-027: Use a string literal union instead of a string enum.",
    `Every member of enum \`${name}\` is a string. Replace it with an`,
    "`as const` object and a union type derived from it, keeping the name",
    "for both. See packages/lint/docs/rules/prefer-string-union.md.",
  ].join(" ");
}

const FIXTURES: readonly RuleFixture[] = [
  {
    path: "src/stringEnum.ts",
    source: 'export enum Color {\n  Red = "red",\n  Blue = "blue",\n}\n',
    reports: [_buildReport("Color")],
  },
  {
    path: "src/templateEnum.ts",
    source: "enum Mode {\n  Light = `light`,\n}\n\nconsole.log(Mode.Light);\n",
    reports: [_buildReport("Mode")],
  },
  {
    path: "src/constEnum.ts",
    source: 'export const enum Size {\n  Small = "s",\n}\n',
    reports: [_buildReport("Size")],
  },
  {
    path: "src/quotedKeys.ts",
    source: 'export enum Header {\n  "content-type" = "Content-Type",\n}\n',
    reports: [_buildReport("Header")],
  },
  {
    path: "src/numericEnum.ts",
    source:
      "export enum Level {\n  Low,\n  High,\n}\n\nexport enum Code {\n  Ok = 200,\n}\n",
    reports: [],
  },
  {
    path: "src/mixedEnum.ts",
    source: 'export enum Mixed {\n  A = "a",\n  B = 1,\n}\n',
    reports: [],
  },
  {
    path: "src/emptyEnum.ts",
    source: "export enum Empty {}\n",
    reports: [],
  },
  {
    path: "src/declaredEnum.ts",
    source: 'export declare enum Ambient {\n  A = "a",\n}\n',
    reports: [],
  },
  {
    path: "src/declarations.d.ts",
    source: 'export enum InDeclaration {\n  A = "a",\n}\n',
    reports: [],
  },
  {
    path: "src/declaredModule.ts",
    source:
      'declare module "external" {\n  enum Inner {\n    A = "a",\n  }\n}\n',
    reports: [],
  },
];

describeRuleFixtures({
  ruleName: "prefer-string-union",
  pageName: "prefer-string-union",
  fixtures: FIXTURES,
});
