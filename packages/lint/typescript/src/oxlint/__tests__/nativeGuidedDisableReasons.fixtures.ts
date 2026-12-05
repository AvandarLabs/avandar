import type { GuidedFixture } from "./nativeGuidedRules.fixtures";

const DISABLE_REASON_CODE: string = "avandar(require-disable-reason)";

/** Disables an explicit `any` with the given directive, then logs it. */
function _buildAnyDisableSource(directive: string): string {
  return [
    `// ${directive}`,
    "const value: any = 1;",
    "",
    "console.log(value);",
    "",
  ].join("\n");
}

/**
 * Builds fixtures for disables of built-in rules the root configuration
 * lists in `require-disable-reason`'s `ruleNames`: a bare disable, a
 * reasoned one, an alias Oxlint resolves to a listed rule, a disable naming a
 * listed and an unlisted rule, and an unlisted rule alone.
 */
export function createDisableReasonFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/bareAnyDisable.ts",
      source: _buildAnyDisableSource(
        "oxlint-disable-next-line typescript/no-explicit-any",
      ),
      codes: [DISABLE_REASON_CODE],
    },
    {
      path: "src/reasonedAnyDisable.ts",
      source: _buildAnyDisableSource(
        "oxlint-disable-next-line typescript/no-explicit-any -- Library type",
      ),
      codes: [],
    },
    {
      path: "src/aliasAnyDisable.ts",
      source: _buildAnyDisableSource(
        "eslint-disable-next-line @typescript-eslint/no-explicit-any",
      ),
      codes: [DISABLE_REASON_CODE],
    },
    {
      path: "src/severalRulesDisable.ts",
      source: _buildAnyDisableSource(
        "oxlint-disable-next-line no-var, typescript/no-explicit-any",
      ),
      codes: [DISABLE_REASON_CODE],
    },
    {
      path: "src/unlistedRuleDisable.ts",
      source: [
        "// oxlint-disable-next-line no-var",
        "var value = 1;",
        "",
        "console.log(value);",
        "",
      ].join("\n"),
      codes: [],
    },
  ];
}
