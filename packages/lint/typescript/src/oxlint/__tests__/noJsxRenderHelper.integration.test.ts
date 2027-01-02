import { expect, it } from "vitest";
import {
  describeRuleFixtures,
  lintGuidedFixtures,
} from "./OxlintRuleTestHelpers";

const message =
  "avlint-ts-033: Extract JSX-only helpers as components. This private helper only returns JSX and is called directly. Move it into a component file and render it as JSX. See packages/lint/docs/rules/no-jsx-render-helper.md.";
const fixtures = [
  {
    path: "positive.tsx",
    source:
      "function _badge() { return <i />; }\nexport function Row() { return <>{_badge()}{_badge()}</>; }\n",
    target: "_badge",
    line: 1,
  },
  {
    path: "typed.tsx",
    source:
      "function plain(p: Props): JSX.Element { const {x} = p; return <>{x}</>; }\nexport function Row(p: Props) { return <>{plain(p)}</>; }\n",
    target: "plain",
    line: 1,
  },
  {
    path: "destructure.tsx",
    source:
      "function badge(p: Props) { const { x } = p; return <i>{x}</i>; }\nexport function Row(p: Props) { return <>{badge(p)}</>; }\n",
    target: "badge",
    line: 1,
  },
  {
    path: "ordinary.ts",
    source:
      "function badge() { return null; }\nexport function Row() { return badge(); }\n",
    target: undefined,
    line: 0,
  },
  {
    path: "arrow.jsx",
    source: "const badge = () => <i />;\nexport const Row = () => badge();\n",
    target: "badge",
    line: 1,
  },
  {
    path: "unicode.tsx",
    source:
      "// 🐈\r\nfunction badge() { return <i />; }\r\nexport function Row() { return <>{badge()}</>; }\r\n",
    target: "badge",
    line: 2,
  },
  {
    path: "disable.tsx",
    source:
      "// oxlint-disable-next-line avandar/no-jsx-render-helper -- Legacy helper\nfunction first() { return <i />; }\nfunction second() { return <b />; }\nexport function Row() { return <>{first()}{second()}</>; }\n",
    target: "second",
    line: 3,
  },
  ...[
    "function badge() { return <i />; } export function Row() { return <>{items.map(function Item() { return <>{badge()}</>; })}</>; }",
    "function Badge() { return <i />; } export function Row() { return <>{Badge()}</>; }",
    "function badge() { return <i />; } export { badge }; export function Row() { return <>{badge()}</>; }",
    "function badge() { return <i />; } export function Row() { return <>{[1].map(() => badge())}</>; }",
    "function useBadge() { return <i />; } export function Row() { return <>{useBadge()}</>; }",
    "let badge = () => <i />; badge = other; export function Row() { return <>{badge()}</>; }",
    "function badge() { return <i />; } consume(badge); export function Row() { return <>{badge()}</>; }",
    "function badge() { return <i />; } export function Row() { consume(badge); return <>{badge()}</>; }",
    "function badge() { return <i />; } export function Row(badge: any) { return <>{badge()}</>; }",
    "function badge() { return <>{badge()}</>; } export function Row() { return <>{badge()}</>; }",
    "function badge(p: any) { if (p) return <i />; return <b />; } export function Row() { return <>{badge(true)}</>; }",
    "function badge() { log(); return <i />; } export function Row() { return <>{badge()}</>; }",
    "function badge() { return <i />; return null; } export function Row() { return <>{badge()}</>; }",
  ].map((source, index) => {
    return {
      path: `negative-${index}.tsx`,
      source,
      target: undefined,
      line: 0,
    };
  }),
].map((fixture) => {
  return {
    ...fixture,
    reports: fixture.target ? [`${fixture.line}: ${message}`] : [],
  };
});
let cached: ReturnType<typeof lintGuidedFixtures> | undefined;
function _passes() {
  return (cached ??= lintGuidedFixtures({
    ruleName: "no-jsx-render-helper",
    fixtures,
  }));
}
describeRuleFixtures({
  ruleName: "no-jsx-render-helper",
  pageName: "no-jsx-render-helper",
  fixtures,
  guidedPasses: _passes,
});
it("reports exact spans and preserves bytes in every fix mode", async () => {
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
      const diagnostic = reports[0]!;
      const start = fixture.source.indexOf(fixture.target);
      expect(diagnostic.code).toBe("avandar(no-jsx-render-helper)");
      expect(diagnostic.severity).toBe("error");
      expect(diagnostic.message).toBe(message);
      expect(diagnostic.labels[0]?.span).toMatchObject({
        offset: Buffer.byteLength(fixture.source.slice(0, start)),
        length: Buffer.byteLength(fixture.target),
      });
      if (fixture.path === "positive.tsx") {
        const span = diagnostic.labels[0]!.span;
        expect([span.line, span.column]).toEqual([1, 10]);
      }
    });
  });
});
