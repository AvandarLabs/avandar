import { expect, it } from "vitest";
import {
  describeRuleFixtures,
  lintGuidedFixtures,
} from "./OxlintRuleTestHelpers";

const RULE_NAME = "no-translation-function-escape";
const MESSAGE =
  "avlint-ts-035: Keep the translator in its macro scope. This use passes the translation function as a value. Pass translated text or pass i18n and resolve a msg descriptor. See packages/lint/docs/rules/no-translation-function-escape.md.";

function _fixture({
  path,
  source,
  targets = [],
}: {
  path: string;
  source: string;
  targets?: ReadonlyArray<
    Readonly<{
      line: number;
      text: string;
      column?: number;
    }>
  >;
}) {
  return {
    path,
    source,
    targets,
    reports: targets.map(({ line }) => {
      return `${line}: ${MESSAGE}`;
    }),
  };
}

const fixtures = [
  _fixture({
    path: "jsx-in-plain-file.js",
    source:
      'import { t as translate } from "@lingui/core/macro";\nconsume(translate);\nconst view = <Widget renderText={translate}>{translate}</Widget>;\nconst fragment = <>{translate}</>;\nconst stored = { translate };\n',
    targets: [
      { line: 2, text: "translate" },
      { line: 5, text: "translate" },
    ],
  }),
  _fixture({
    path: "aliased.ts",
    source:
      'import { useLingui as useCopy } from "@lingui/react/macro";\nconst { t: tr, i18n } = useCopy();\nbuildLabel(tr);\nbuildLabel(i18n);\n',
    targets: [{ line: 3, text: "tr", column: 12 }],
  }),
  _fixture({
    path: "core-macro.js",
    source:
      'import { t } from "@lingui/core/macro";\nconsume(t);\nfunction f() { return t; }\nconst alias = t;\nlet slot;\nslot = t;\nconst concise = () => t;\nconst record = { t };\nconst object = { translate: t };\nconst array = [t];\nnew Holder(t);\n',
    targets: [
      { line: 2, text: "t" },
      { line: 3, text: "t" },
      { line: 4, text: "t" },
      { line: 6, text: "t" },
      { line: 7, text: "t" },
      { line: 8, text: "t" },
      { line: 9, text: "t" },
      { line: 10, text: "t" },
      { line: 11, text: "t" },
    ],
  }),
  _fixture({
    path: "core-alias.tsx",
    source:
      'import { t as translate } from "@lingui/core/macro";\nconst view = <Widget renderText={translate} />;\nconsume(translate as Translator);\nconst make = () => (translate satisfies Translator);\nconst array = [translate!];\n',
    targets: [
      { line: 2, text: "translate" },
      { line: 3, text: "translate" },
      { line: 4, text: "translate" },
      { line: 5, text: "translate" },
    ],
  }),
  _fixture({
    path: "destructured.tsx",
    source:
      'import { useLingui } from "@lingui/react/macro";\nconst { t } = useLingui();\nconsume("field", t);\nconst view = <Widget t={t} />;\nconst stored = { t };\n',
    targets: [
      { line: 3, text: "t" },
      { line: 4, text: "t" },
      { line: 5, text: "t" },
    ],
  }),
  _fixture({
    path: "quoted-key.ts",
    source:
      'import { useLingui } from "@lingui/react/macro";\nconst { "t": translate } = useLingui();\nconsume(translate);\n',
    targets: [{ line: 3, text: "translate" }],
  }),
  _fixture({
    path: "direct-member.tsx",
    source:
      'import { useLingui as useCopy } from "@lingui/react/macro";\nconsume(useCopy().t);\nconst view = <Widget t={useCopy().t} />;\nconst record = { t: useCopy().t };\nconst array = [useCopy().t];\nconst f = () => useCopy().t;\n',
    targets: [
      { line: 2, text: "useCopy().t" },
      { line: 3, text: "useCopy().t" },
      { line: 4, text: "useCopy().t" },
      { line: 5, text: "useCopy().t" },
      { line: 6, text: "useCopy().t" },
    ],
  }),
  _fixture({
    path: "wrapper.ts",
    source:
      'import { t as tr } from "@lingui/core/macro";\nconsume(<Translator>tr);\nconsume(((tr) as Translator)!);\n',
    targets: [
      { line: 2, text: "tr" },
      { line: 3, text: "tr" },
    ],
  }),
  _fixture({
    path: "unicode.ts",
    source:
      'import { t as tr } from "@lingui/core/macro";\r\nconsume("🐈", tr);\r\n',
    targets: [{ line: 2, text: "tr" }],
  }),
  _fixture({
    path: "children-props.tsx",
    source:
      'import { t as tr } from "@lingui/core/macro";\nconst view = <RenderLabel>{tr}</RenderLabel>;\nconst fragment = <>{tr}</>;\nconst lexical = <RenderLabel>{() => tr`Hello`}</RenderLabel>;\nconst returned = <RenderLabel>{() => tr}</RenderLabel>;\nconst text = <RenderLabel>{tr`Saved`}</RenderLabel>;\n',
    targets: [
      { line: 2, text: "tr" },
      { line: 3, text: "tr" },
      { line: 5, text: "tr" },
    ],
  }),
  _fixture({
    path: "default-escape.ts",
    source:
      'import { t as tr } from "@lingui/core/macro";\nimport { useLingui } from "@lingui/react/macro";\nfunction buildLabel(translate = tr) { consume(translate); }\nconst { render: fallback = tr } = config;\nconst [first = tr] = options;\nconst { t: uncertain = tr } = useLingui();\nconsume(uncertain);\n',
    targets: [
      { line: 3, text: "tr", column: 33 },
      { line: 4, text: "tr" },
      { line: 5, text: "tr" },
      { line: 6, text: "tr" },
    ],
  }),
  _fixture({
    path: "react-dependencies.tsx",
    source:
      'import { useEffect as effect, useLayoutEffect, useMemo, useCallback, useImperativeHandle } from "react";\nimport React from "react";\nimport * as R from "react";\nimport { useLingui } from "@lingui/react/macro";\nconst { t } = useLingui();\neffect(() => t`Hello`, [t]);\nuseLayoutEffect(() => {}, [t as Translator]);\nuseMemo(() => t`Label`, ([t] as readonly unknown[]));\nuseCallback(() => t`Label`, [t]);\nuseImperativeHandle(ref, () => ({ label: t`Label` }), [t]);\nReact.useEffect(() => {}, [t]);\nR.useMemo(() => {}, [useLingui().t]);\n',
  }),
  _fixture({
    path: "react-lookalikes.ts",
    source:
      'import { useEffect as effect } from "react";\nimport { useMemo } from "other";\nimport { t as tr } from "@lingui/core/macro";\nfunction local(effect: any) { effect(() => {}, [tr]); }\nuseMemo(() => {}, [tr]);\neffect([tr], []);\n',
    targets: [
      { line: 4, text: "tr" },
      { line: 5, text: "tr" },
      { line: 6, text: "tr" },
    ],
  }),
  _fixture({
    path: "wrong-imperative-slot.ts",
    source:
      'import { useImperativeHandle } from "react";\nimport { t as tr } from "@lingui/core/macro";\nuseImperativeHandle(ref, [tr], []);\n',
    targets: [{ line: 3, text: "tr" }],
  }),
  _fixture({
    path: "shadowed.ts",
    source:
      'import { t } from "@lingui/core/macro";\nimport { useLingui } from "@lingui/react/macro";\nfunction f(t: unknown) { consume(t); }\nfunction g(useLingui: () => any) { const { t } = useLingui(); consume(t); consume(useLingui().t); }\n',
  }),
  _fixture({
    path: "other.ts",
    source:
      'import { useLingui as useCopy, t } from "other";\nconst { t: tr } = useCopy();\nconsume(tr);\nconsume(t);\nconsume(useCopy().t);\n',
  }),
  _fixture({
    path: "runtime-lingui.ts",
    source:
      'import { useLingui } from "@lingui/react";\nconst { t } = useLingui();\nconsume(t);\nconsume(useLingui().t);\n',
  }),
  _fixture({
    path: "unknown-binding.ts",
    source:
      'import { useLingui } from "@lingui/react/macro";\nconst { t: fallback = other } = useLingui();\nconst { t: { nested } } = useLingui();\nconst { [key]: computed } = useLingui();\nconst { ...rest } = useLingui();\nconst { t: indirect } = getLingui();\nlet { t: changed } = useLingui();\nchanged = other;\nconsume(fallback, nested, computed, rest, indirect, changed);\nconsume(useLingui()?.t);\nconsume(useLingui()["t"]);\nconsume(useLingui?.().t);\n',
  }),
  _fixture({
    path: "reassigned.ts",
    source:
      'import { t } from "@lingui/core/macro";\nt = other;\nconsume(t);\n',
  }),
  _fixture({
    path: "type-only.ts",
    source:
      'import type { t } from "@lingui/core/macro";\nimport { type useLingui } from "@lingui/react/macro";\nconst { t: tr } = useLingui();\nconsume(t, tr);\n',
  }),
  _fixture({
    path: "safe-macro-uses.tsx",
    source:
      'import { t, msg } from "@lingui/core/macro";\nimport { useLingui } from "@lingui/react/macro";\nconst { t: tr, i18n } = useLingui();\nconst text = t`Saved`;\nconsume(t("Saved"));\nconsume(tr`Saved`);\nconsume(tr("Saved"));\nconsume(useLingui().t`Saved`);\nconsume(useLingui().t("Saved"));\nconsume(i18n, msg, msg`Saved`, i18n._(msg`Saved`));\nconst lexical = () => tr`Saved`;\nconst object = {t: "key", tr: "key"};\nconst view = <Widget tr={text} />;\ntype Translator = typeof tr;\ntype Alias = typeof t;\n',
  }),
  _fixture({
    path: "disable.ts",
    source:
      'import { t } from "@lingui/core/macro";\n// oxlint-disable-next-line avandar/no-translation-function-escape -- Verified custom macro transform\nconsume(t);\nconsume(t);\n',
    targets: [{ line: 4, text: "t" }],
  }),
];
let guidedPasses: ReturnType<typeof lintGuidedFixtures> | undefined;
function _getGuidedPasses() {
  return (guidedPasses ??= lintGuidedFixtures({
    ruleName: RULE_NAME,
    fixtures,
  }));
}
describeRuleFixtures({
  ruleName: RULE_NAME,
  pageName: RULE_NAME,
  fixtures,
  guidedPasses: _getGuidedPasses,
});
it("reports the original reference at exact byte spans and preserves sources on all three passes", async () => {
  const passes = await _getGuidedPasses();
  passes.forEach(({ output, sources }) => {
    fixtures.forEach((fixture) => {
      const reports = output.diagnostics
        .filter(({ filename }) => {
          return filename === fixture.path;
        })
        .sort((left, right) => {
          return left.labels[0]!.span.offset - right.labels[0]!.span.offset;
        });
      const bytes = Buffer.from(fixture.source);
      const lines = fixture.source.split("\n");
      expect(sources.get(fixture.path)).toEqual(bytes);
      expect(reports).toHaveLength(fixture.targets.length);
      fixture.targets.forEach((target, index) => {
        const diagnostic = reports[index]!;
        const span = diagnostic.labels[0]!.span;
        const lineStart =
          lines.slice(0, target.line - 1).join("\n").length +
          (target.line === 1 ? 0 : 1);
        const start =
          lineStart +
          (target.column === undefined
            ? lines[target.line - 1]!.lastIndexOf(target.text)
            : target.column - 1);
        expect(diagnostic.code).toBe("avandar(no-translation-function-escape)");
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
