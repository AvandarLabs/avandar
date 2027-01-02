import { expect, it } from "vitest";
import {
  describeRuleFixtures,
  lintGuidedFixtures,
} from "./OxlintRuleTestHelpers";

const message =
  "avlint-ts-034: Name multiline React effects. This useEffect callback spans lines and has no name. Give the callback a descriptive function name. See packages/lint/docs/rules/named-effect-callback.md.";
const callback = "() => {\n  sync();\n}";
const fn = "function () {\n  sync();\n}";
const source = `import { useEffect as run } from "react";\nrun(${callback}, []);\n`;
const fixtures = [
  {
    path: "positive.tsx",
    source,
    reports: [`2: ${message}`],
    target: callback,
  },
  {
    path: "function.tsx",
    source: `import * as React from "react";\nReact.useEffect(${fn}, []);\n`,
    reports: [`2: ${message}`],
    target: fn,
  },
  {
    path: "assertion.tsx",
    source: `import React from "react";\nReact.useEffect(((${callback}) as () => void), []);\n`,
    reports: [`2: ${message}`],
    target: callback,
  },
  {
    path: "unicode.tsx",
    source: `import { useEffect } from "react";\r\n// 🐈\r\nuseEffect(${callback}, []);\r\n`,
    reports: [`3: ${message}`],
    target: callback,
  },
  {
    path: "shadow.tsx",
    source: `import { useEffect as run } from "react";\nfunction nested(run: any) { run(${callback}, []); }\n`,
    reports: [],
    target: undefined,
  },
  {
    path: "other.tsx",
    source: `import { run } from "other";\nrun(${callback}, []);\n`,
    reports: [],
    target: undefined,
  },
  {
    path: "negative.tsx",
    source: `import React, { useEffect, useLayoutEffect } from "react";\nuseEffect(function named() {\n sync();\n}, []);\nuseEffect(reference, []);\nuseLayoutEffect(${callback}, []);\nReact?.useEffect(${callback}, []);\nReact["useEffect"](${callback}, []);\nuseEffect(\n () => sync(),\n []);\n`,
    reports: [],
    target: undefined,
  },
  {
    path: "reassigned.tsx",
    source: `import { useEffect as run } from "react";\nrun = other;\nrun(${callback}, []);\n`,
    reports: [],
    target: undefined,
  },
  {
    path: "type-specifier.tsx",
    source: `import { type useEffect as run } from "react";\nrun(${callback}, []);\n`,
    reports: [],
    target: undefined,
  },
  {
    path: "lookalikes.tsx",
    source: `import React from "other";\nReact.useEffect(${callback}, []);\nconst local = { useEffect() {} };\nlocal.useEffect(${callback}, []);\n`,
    reports: [],
    target: undefined,
  },
  {
    path: "type.tsx",
    source: `import type { useEffect as run } from "react";\nrun(${callback}, []);\n`,
    reports: [],
    target: undefined,
  },
  {
    path: "disable.tsx",
    source: `import { useEffect } from "react";\n// oxlint-disable-next-line avandar/named-effect-callback -- Legacy callback\nuseEffect(${callback}, []);\nuseEffect(${callback}, []);\n`,
    reports: [`6: ${message}`],
    target: callback,
    last: true,
  },
];
let guidedPasses: ReturnType<typeof lintGuidedFixtures> | undefined;
function _getGuidedPasses() {
  return (guidedPasses ??= lintGuidedFixtures({
    ruleName: "named-effect-callback",
    fixtures,
  }));
}
describeRuleFixtures({
  ruleName: "named-effect-callback",
  pageName: "named-effect-callback",
  fixtures,
  guidedPasses: _getGuidedPasses,
});
it("reports exact byte spans and preserves sources through both fix modes", async () => {
  const passes = await _getGuidedPasses();
  passes.forEach(({ output, sources }) => {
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
      const start = fixture.last
        ? fixture.source.lastIndexOf(fixture.target)
        : fixture.source.indexOf(fixture.target);
      expect(diagnostic.code).toBe("avandar(named-effect-callback)");
      expect(diagnostic.severity).toBe("error");
      expect(diagnostic.message).toBe(message);
      expect(diagnostic.labels[0]?.span).toMatchObject({
        offset: Buffer.byteLength(fixture.source.slice(0, start)),
        length: Buffer.byteLength(fixture.target),
      });
      const span = diagnostic.labels[0]!.span;
      expect(
        Buffer.from(fixture.source)
          .subarray(span.offset, span.offset + span.length)
          .toString(),
      ).toBe(fixture.target);
      if (fixture.path === "positive.tsx") {
        expect([span.line, span.column]).toEqual([2, 5]);
      }
    });
  });
});
