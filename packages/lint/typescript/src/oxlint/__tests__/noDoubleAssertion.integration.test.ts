import { describeRuleFixtures } from "./OxlintRuleTestHelpers";
import type { RuleFixture } from "./OxlintRuleTestHelpers";

const MESSAGE: string = [
  "avlint-ts-026: Do not assert a type through `unknown`. This assertion",
  "casts through `unknown`, which skips the check that the value's type and",
  "the target type are related. Delete it if the value already fits,",
  "otherwise fix the upstream type, and keep it only with a reasoned disable",
  "when TypeScript cannot prove the relationship.",
  "See packages/lint/docs/rules/no-double-assertion.md.",
].join(" ");

const DECLARATIONS: string =
  "declare const input: string;\ntype Target = { name: string };\n";

function _buildSource(statements: readonly string[]): string {
  return `${DECLARATIONS}${statements.join("\n")}\n`;
}

const FIXTURES: readonly RuleFixture[] = [
  {
    path: "src/asUnknown.ts",
    source: _buildSource(["export const value = input as unknown as Target;"]),
    reports: [`3: ${MESSAGE}`],
  },
  {
    path: "src/parenthesized.ts",
    source: _buildSource([
      "export const value = (input as unknown) as Target;",
    ]),
    reports: [`3: ${MESSAGE}`],
  },
  {
    path: "src/angleBrackets.ts",
    source: _buildSource([
      "export const angle = <Target>(<unknown>input);",
      "export const mixed = <Target>(input as unknown);",
    ]),
    reports: [`3: ${MESSAGE}`, `4: ${MESSAGE}`],
  },
  {
    path: "src/chained.ts",
    source: _buildSource([
      "type Other = { label: string };",
      "export const value = input as unknown as Target as Other;",
    ]),
    reports: [`4: ${MESSAGE}`],
  },
  {
    path: "src/twoOnOneLine.ts",
    source: _buildSource([
      "export const pair = [input as unknown as Target, input as unknown as Target];",
    ]),
    reports: [`3: ${MESSAGE}`, `3: ${MESSAGE}`],
  },
  {
    path: "src/Component.tsx",
    source: _buildSource(["export const value = input as unknown as Target;"]),
    reports: [`3: ${MESSAGE}`],
  },
  {
    path: "src/singleAssertions.ts",
    source: _buildSource([
      "export const target = input as unknown;",
      'export const literal = "a" as const;',
      "export const name = input as string;",
      "export const checked = { name: input } satisfies Target as Target;",
      "export const nonNull = (input as unknown)!;",
    ]),
    reports: [],
  },
  {
    path: "src/anyDouble.ts",
    source: _buildSource(["export const value = input as any as Target;"]),
    reports: [],
  },
];

describeRuleFixtures({
  ruleName: "no-double-assertion",
  pageName: "no-double-assertion",
  fixtures: FIXTURES,
});
