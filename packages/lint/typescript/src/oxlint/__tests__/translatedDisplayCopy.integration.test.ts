import { expect, it } from "vitest";
import {
  describeRuleFixtures,
  lintGuidedFixtures,
} from "./OxlintRuleTestHelpers";
import { FIXTURES, MESSAGE, RULE_NAME } from "./translatedDisplayCopy.fixtures";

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
it("reports exact byte spans and preserves sources on all three passes", async () => {
  const passes = await _getGuidedPasses();
  passes.forEach(({ output, sources }) => {
    FIXTURES.forEach((fixture) => {
      const reports = output.diagnostics
        .filter(({ filename }) => {
          return filename === fixture.path;
        })
        .sort((left, right) => {
          return left.labels[0]!.span.offset - right.labels[0]!.span.offset;
        });
      const bytes = Buffer.from(fixture.source);
      expect(sources.get(fixture.path)).toEqual(bytes);
      expect(reports).toHaveLength(fixture.targets.length);
      fixture.targets.forEach((target, index) => {
        const diagnostic = reports[index]!;
        const span = diagnostic.labels[0]!.span;
        const start = target.last
          ? fixture.source.lastIndexOf(target.text)
          : fixture.source.indexOf(target.text);
        expect(diagnostic.code).toBe("avandar(translated-display-copy)");
        expect(diagnostic.severity).toBe("error");
        expect(diagnostic.message).toBe(MESSAGE);
        expect(span).toMatchObject({
          offset: Buffer.byteLength(fixture.source.slice(0, start)),
          length: Buffer.byteLength(target.text),
          line: target.line,
        });
        expect(
          bytes
            .subarray(span.offset, span.offset + span.length)
            .toString("utf8"),
        ).toBe(target.text);
        if (target.column !== undefined) {
          expect(span.column).toBe(target.column);
        }
      });
    });
  });
});
