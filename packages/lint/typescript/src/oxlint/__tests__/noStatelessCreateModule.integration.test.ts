import { expect, it } from "vitest";
import {
  FIXTURES,
  MESSAGE,
  RULE_NAME,
} from "./noStatelessCreateModule.fixtures";
import {
  describeRuleFixtures,
  lintGuidedFixtures,
} from "./OxlintRuleTestHelpers";

let guidedPasses: ReturnType<typeof lintGuidedFixtures> | undefined;
function _getGuidedPasses() {
  return (guidedPasses ??= lintGuidedFixtures({
    ruleName: RULE_NAME,
    fixtures: FIXTURES,
  }));
}

describeRuleFixtures({
  ruleName: RULE_NAME,
  pageName: RULE_NAME,
  fixtures: FIXTURES,
  guidedPasses: _getGuidedPasses,
});

it("reports exact callee spans without changing sources in any fix mode", async () => {
  (await _getGuidedPasses()).forEach(({ output, sources }) => {
    expect(
      output.diagnostics.filter((diagnostic) => {
        return diagnostic.code !== `avandar(${RULE_NAME})`;
      }),
    ).toEqual([]);
    FIXTURES.forEach((fixture) => {
      const reports = output.diagnostics.filter((diagnostic) => {
        return diagnostic.filename === fixture.path;
      });
      expect(sources.get(fixture.path)).toEqual(Buffer.from(fixture.source));
      expect(reports, fixture.path).toHaveLength(fixture.target ? 1 : 0);
      if (!fixture.target) {
        return;
      }
      const diagnostic = reports[0]!;
      const start = fixture.last
        ? fixture.source.lastIndexOf(`${fixture.target}("`)
        : fixture.source.indexOf(`${fixture.target}("`);
      expect(diagnostic.code).toBe(`avandar(${RULE_NAME})`);
      expect(diagnostic.severity).toBe("error");
      expect(diagnostic.message).toBe(MESSAGE);
      expect(diagnostic.labels[0]?.span).toMatchObject({
        offset: Buffer.byteLength(fixture.source.slice(0, start)),
        length: Buffer.byteLength(fixture.target),
        line: fixture.line,
      });
      if (fixture.path === "alias.ts") {
        expect(diagnostic.labels[0]?.span.column).toBe(24);
      }
      const span = diagnostic.labels[0]!.span;
      expect(
        Buffer.from(fixture.source)
          .subarray(span.offset, span.offset + span.length)
          .toString(),
      ).toBe(fixture.target);
    });
  });
});
