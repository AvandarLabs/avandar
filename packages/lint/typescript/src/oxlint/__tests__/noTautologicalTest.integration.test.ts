import { expect, it } from "vitest";
import {
  describeRuleFixtures,
  lintGuidedFixtures,
} from "./OxlintRuleTestHelpers";

const message =
  "avlint-common-010: Test observable behavior. This Vitest assertion has a predetermined result. Assert a result that changes when the behavior breaks. See packages/lint/docs/rules/no-tautological-test.md.";
function _wrap(body: string) {
  return `import { it, expect } from "vitest";\nit("case", () => { ${body} });\n`;
}
const positives = [
  ...["toBe", "toEqual", "toStrictEqual"].flatMap((matcher) => {
    return ['"hello"', '""', "true", "false", "null", "42", "0"].map(
      (value) => {
        return { body: `expect(${value}).${matcher}(${value});`, matcher };
      },
    );
  }),
  { body: "const value = 'same'; expect(value).toBe(value);", matcher: "toBe" },
  { body: "expect(true).toBeTruthy();", matcher: "toBeTruthy" },
  { body: "expect(false).toBeFalsy();", matcher: "toBeFalsy" },
];
const negatives = [
  "expect(1).toBe(2);",
  "expect(1 + 1).toBe(2);",
  "expect(true).not.toBe(true);",
  'expect(typeof result).toBe("function");',
  "expect(object.value).toBe(object.value);",
  "expect(factory()).toBe(factory());",
  "expect(true).toBeFalsy();",
  "expect(false).toBeTruthy();",
  "expect(true).toBe(true, true);",
  "expect(true, true).toBe(true);",
  "expect(true).toBeTruthy(true);",
  "expect(-1).toBe(-1);",
  "expect(undefined).toBe(undefined);",
  "expect(`same`).toBe(`same`);",
  "expect(value).toBe(value); const value = 1;",
  "const value = 1; expect(value).toEqual(value);",
  "let value = 1; expect(value).toBe(value);",
  "const value = factory(); expect(value).toBe(value);",
  "const value = 1; value = 2; expect(value).toBe(value);",
  "function nested() { expect(true).toBe(true); } nested();",
  "const expect = local; expect(true).toBe(true);",
  'expect["toBe"](true);',
  "expect(true)?.toBe(true);",
];
const fixtures = [
  ...positives.map(({ body, matcher }, index) => {
    return {
      path: `positive-${index}.test.ts`,
      source: _wrap(body),
      reports: [`2: ${message}`],
      target: matcher,
    };
  }),
  ...negatives.map((body, index) => {
    return {
      path: `negative-${index}.test.ts`,
      source: _wrap(body),
      reports: [],
      target: undefined,
    };
  }),
  {
    path: "alias.test.ts",
    source:
      'import { it as run, expect as expectValue } from "vitest";\nrun("flag", () => { expectValue(true).toBe(true); });\n',
    reports: [`2: ${message}`],
    target: "toBe",
  },
  {
    path: "check.test.ts",
    source:
      'import { it, expect as check } from "vitest";\nit("flag", () => { check(true).toBe(true); });\n',
    reports: [],
    target: undefined,
  },
  {
    path: "standalone.test.ts",
    source: 'import { expect } from "vitest";\nexpect(true).toBe(true);\n',
    reports: [],
    target: undefined,
  },
  {
    path: "hook.test.ts",
    source:
      'import { beforeEach, expect } from "vitest";\nbeforeEach(() => { expect(true).toBe(true); });\n',
    reports: [],
    target: undefined,
  },
  {
    path: "playwright.spec.ts",
    source:
      'import { test, expect } from "@playwright/test";\ntest("flag", () => { expect(true).toBe(true); });\n',
    reports: [],
    target: undefined,
  },
  {
    path: "shadow.test.ts",
    source:
      'import { it, expect } from "vitest";\nfunction run(it: any) { it("flag", () => { expect(true).toBe(true); }); }\n',
    reports: [],
    target: undefined,
  },
];
let cached: ReturnType<typeof lintGuidedFixtures> | undefined;
function _passes() {
  return (cached ??= lintGuidedFixtures({
    ruleName: "no-tautological-test",
    fixtures,
  }));
}
describeRuleFixtures({
  ruleName: "no-tautological-test",
  pageName: "no-tautological-test",
  fixtures,
  guidedPasses: _passes,
});
it("reports matcher spans without changing sources in any fix mode", async () => {
  (await _passes()).forEach(({ output, sources }) => {
    fixtures.forEach((fixture) => {
      const reports = output.diagnostics.filter((diagnostic) => {
        return diagnostic.filename === fixture.path;
      });
      expect(sources.get(fixture.path)).toEqual(Buffer.from(fixture.source));
      expect(reports).toHaveLength(fixture.target ? 1 : 0);
      if (!fixture.target) {
        return;
      }
      const span = reports[0]!.labels[0]!.span;
      expect(reports[0]!.severity).toBe("error");
      expect(
        Buffer.from(fixture.source)
          .subarray(span.offset, span.offset + span.length)
          .toString(),
      ).toBe(fixture.target);
    });
  });
});
