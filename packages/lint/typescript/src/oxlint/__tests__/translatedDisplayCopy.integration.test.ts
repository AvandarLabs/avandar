import { expect, it } from "vitest";
import { describeRuleFixtures, lintGuidedFixtures } from "./OxlintRuleTestHelpers";

const RULE_NAME = "translated-display-copy";
const MESSAGE = "avlint-ts-035: Translate display copy. This display position contains literal text. Use Trans or an extractable Lingui message. See packages/lint/docs/rules/translated-display-copy.md.";

type Target = Readonly<{
  line: number;
  text: string;
  last?: boolean;
  column?: number;
}>;

function _fixture({
  path,
  source,
  targets = [],
}: {
  path: string;
  source: string;
  targets?: readonly Target[];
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

// JSX source entities are decoded once; JavaScript string literals are not.
const entityCases = [
  ...[
    "Save", "caf&eacute;", "Terms &amp; conditions", "AT&T", "R&D; more",
    "5&nbsp;km", "保存", "&eacute;", "&Alpha;", "&#65;", "&#x41;",
    "&#x1D400;", "&D;", "&unknown;", "&nbsp", "&amp;nbsp;", "&#X41;",
    "&circ;", "&image;", "https://example.com&nbsp;Save",
    "user&thinsp;name@example.com",
  ].map((text) => { return { text, reports: true }; }),
  ...[
    "&nbsp;", "&middot;", "&times;", "&#215;", "&#xB7;", "&ldquo;",
    "&hellip;", "&mdash;", "&copy; 2020", "5&nbsp;%", "&nbsp;/&nbsp;",
    "&#183;", "·", "&#138;", "&apos;", "&lt;&gt;",
    "https&#58;//example.com", "user&#64;example.com",
    "&weierp;", "&Prime;", "&Dagger;", "&zwnj;", "&thinsp;",
    "&nbsp;https://example.com&nbsp;", "&ensp;user@example.com&emsp;",
  ].map((text) => { return { text, reports: false }; }),
];

const fixtures = [
  ...entityCases.map(({ text, reports }, index) => {
    return _fixture({
      path: `entity-${index}.tsx`,
      source: [
        `const child = <p> ${text} </p>;`,
        `const prop = <p title="${text}" />;`,
      ].join("\n"),
      targets: reports ? [
        { line: 1, text }, { line: 2, text: `"${text}"` },
      ] : [],
    });
  }),
  _fixture({
    path: "entity-interpolation.tsx",
    source: 'const view = <p>&ldquo;{a}&rdquo;&lt;{a}&gt;</p>;\n',
  }),
  _fixture({
    path: "literal-entity-strings.tsx",
    source: [
      'import { notifyError } from "@/utils/notifications/notify";',
      'const view = <p title={"&times;"}>{"&nbsp;"}</p>;',
      'notifyError("&middot;", "&#xB7;");',
    ].join("\n"),
    targets: [
      { line: 2, text: '"&times;"' }, { line: 2, text: '"&nbsp;"' },
      { line: 3, text: '"&middot;"' }, { line: 3, text: '"&#xB7;"' },
    ],
  }),
  _fixture({ path: "jsx-in-plain-file.js", source: 'import { notifySuccess } from "@/utils/notifications/notify";\nnotifySuccess("Saved");\nconst view = <div title="Help">Visible {"Copy"}</div>;\n', targets: [
    { line: 2, text: '"Saved"' },
  ] }),
  _fixture({ path: "nested.tsx", source: 'import { Trans as Tr } from "@lingui/react/macro";\nconst view = <div title="Help"><Tr>Saved</Tr>Retry</div>;\n', targets: [
    { line: 2, text: '"Help"' }, { line: 2, text: "Retry" },
  ] }),
  _fixture({ path: "props.tsx", source: 'const view = <Input label="Name" placeholder={"Find data"} title={`Details`} aria-label="Open menu" aria-description={"Click to open"} alt="Profile photo" />;\n', targets: [
    { line: 1, text: '"Name"' }, { line: 1, text: '"Find data"' }, { line: 1, text: '`Details`' }, { line: 1, text: '"Open menu"' }, { line: 1, text: '"Click to open"' }, { line: 1, text: '"Profile photo"' },
  ] }),
  _fixture({ path: "child-expressions.jsx", source: 'const view = <>Visible {"Quoted"}{`Static template`}<b> Bold </b></>;\n', targets: [
    { line: 1, text: "Visible" }, { line: 1, text: '"Quoted"' }, { line: 1, text: '`Static template`' }, { line: 1, text: "Bold" },
  ] }),
  _fixture({ path: "unicode.tsx", source: 'const view = <div id="🐈"> 保存 </div>;\r\nconst other = <div>\r\n   مرحبا\r\n</div>;\r\n', targets: [
    { line: 1, text: "保存" }, { line: 3, text: "مرحبا", column: 4 },
  ] }),
  _fixture({ path: "macros.tsx", source: 'import { Trans, Plural as Count, Select, SelectOrdinal } from "@lingui/react/macro";\nconst view = <><Trans><strong>Saved</strong>{"Extracted"}<span title="Independent title">Nested</span></Trans><Count value={n} other={<b>Items</b>}><b>Counted</b></Count><Select value={v} other="Other"><i>Selected</i></Select><SelectOrdinal value={n} other="Other"><i>Ordinal</i></SelectOrdinal></>;\n', targets: [
    { line: 2, text: '"Independent title"' },
  ] }),
  _fixture({ path: "intrinsic-alias.tsx", source: 'import { Trans as tr } from "@lingui/react/macro";\nconst view = <tr>Intrinsic row text</tr>;\n', targets: [{ line: 2, text: "Intrinsic row text" }] }),
  _fixture({ path: "namespace-macros.tsx", source: 'import * as L from "@lingui/react/macro";\nconst view = <><L.Trans><strong>Namespace translated</strong>{"Namespace expression"}</L.Trans><L.Plural value={n} other={<b>Namespace option</b>} /><L.Select value={k} other="Other" /><L.SelectOrdinal value={n} other="Ordinal" /></>;\n', targets: [] }),
  _fixture({ path: "namespace-shadowed.tsx", source: 'import * as L from "@lingui/react/macro";\nfunction view(L: any) { return <L.Trans><b>Shadowed namespace</b></L.Trans>; }\n', targets: [{ line: 2, text: "Shadowed namespace" }] }),
  _fixture({ path: "namespace-unrelated.tsx", source: 'import * as L from "other";\nconst view = <L.Trans>Unrelated namespace</L.Trans>;\n', targets: [{ line: 2, text: "Unrelated namespace" }] }),
  _fixture({ path: "namespace-type-only.tsx", source: 'import type * as L from "@lingui/react/macro";\nconst view = <L.Trans>Type namespace</L.Trans>;\n', targets: [{ line: 2, text: "Type namespace" }] }),
  _fixture({ path: "independent-attribute-jsx.tsx", source: 'import { Trans, Plural } from "@lingui/react/macro";\nconst view = <Trans>Read <Link tooltip={<span>Independent copy</span>}>docs</Link><span title={<b>Independent title markup</b>}>body</span></Trans>;\nconst plural = <Plural value={<span>Untranslated value</span>} other={<b title={<i>Independent option attribute</i>}>Option text</b>} />;\n', targets: [
    { line: 2, text: "Independent copy" }, { line: 2, text: "Independent title markup" }, { line: 3, text: "Untranslated value" }, { line: 3, text: "Independent option attribute" },
  ] }),
  _fixture({ path: "conditional-technical.jsx", source: 'const view = <pre>{flag ? <span>Raw debug</span> : null}{flag && <b>Raw status</b>}{[<i>Raw collection</i>]}<span title={<b>Independent debug help</b>}>raw</span></pre>;\n', targets: [{ line: 1, text: "Independent debug help" }] }),
  _fixture({ path: "fragment-macro.tsx", source: 'import { Trans } from "@lingui/react/macro";\nconst view = <Trans>Summary {<><b>Untranslated fragment</b><Trans>Translated fragment item</Trans></>}</Trans>;\n', targets: [{ line: 2, text: "Untranslated fragment" }] }),
  _fixture({ path: "wrapped-technical.tsx", source: 'const view = <pre>{(<b>Raw output</b>) as ReactNode}{(<i>Raw satisfies</i>) satisfies ReactNode}{(<span>Raw nonnull</span>)!}</pre>;\n', targets: [] }),
  _fixture({ path: "wrapped-macro.tsx", source: 'import { Trans } from "@lingui/react/macro";\nconst view = <Trans>{(<b>Untranslated assertion</b>) as ReactNode}</Trans>;\n', targets: [{ line: 2, text: "Untranslated assertion" }] }),
  _fixture({ path: "conditional-macro.tsx", source: 'import { Trans } from "@lingui/react/macro";\nconst view = <Trans>{flag ? <span>Unextracted conditional</span> : <Trans>Extracted conditional</Trans>}</Trans>;\n', targets: [{ line: 2, text: "Unextracted conditional" }] }),
  _fixture({ path: "shadowed.tsx", source: 'import { Trans } from "@lingui/react/macro";\nfunction view(Trans: any) { return <Trans><b>Shadowed</b></Trans>; }\n', targets: [{ line: 2, text: "Shadowed" }] }),
  _fixture({ path: "other.tsx", source: 'import { Trans as Tr } from "other";\nconst view = <Tr>Unrelated</Tr>;\n', targets: [{ line: 2, text: "Unrelated" }] }),
  _fixture({ path: "type-only.tsx", source: 'import type { Trans } from "@lingui/react/macro";\nconst view = <Trans>Type only</Trans>;\n', targets: [{ line: 2, text: "Type only" }] }),
  _fixture({ path: "technical.jsx", source: 'const view = <><code>SELECT * FROM foo<b>{"Code"}</b></code><pre>Raw</pre><style>{"body { color: red; }"}</style><script>{`run()`}</script><code title="Explain code">item</code></>;\n', targets: [{ line: 1, text: '"Explain code"' }] }),
  _fixture({ path: "jsx-nondisplay.tsx", source: 'const view = <><Input id="row-id" data-testid="input-name" name="customer" value="active" variant="outline" className="text" detail="raw detail" label={kind} placeholder={t`Find data`} title={i18n._(msg`Details`)} aria-label={getCopy()} aria-description={`Item ${id}`} alt="https://example.com/icon.svg" /><b>https://example.com</b><b>mailto:mail@example.com</b><b>user@example.com</b><b>https:</b><b>!? 42</b><b> </b><b>{123}</b><b>{`...`}</b><b>{"😊"}</b><b>{value}</b></>;\n' }),
  _fixture({ path: "notifications.ts", source: 'import { notifyError as fail } from "@/utils/notifications/notify";\nfail({title:"Save failed", message:"Try again", detail:"raw"});\n', targets: [
    { line: 2, text: '"Save failed"' }, { line: 2, text: '"Try again"' },
  ] }),
  _fixture({ path: "notification-positional.js", source: 'import { notifySuccess as ok, notifyWarning, notifyError } from "@/utils/notifications/notify";\nok("Saved");\nnotifyWarning(`Check again`);\nnotifyError("Failed", "Try later");\nnotifyError(`Could not save`, `Retry now`);\n', targets: [
    { line: 2, text: '"Saved"' }, { line: 3, text: '`Check again`' }, { line: 4, text: '"Failed"' }, { line: 4, text: '"Try later"' }, { line: 5, text: '`Could not save`' }, { line: 5, text: '`Retry now`' },
  ] }),
  _fixture({ path: "notification-objects.tsx", source: 'import { notifySuccess, notifyWarning } from "@/utils/notifications/notify";\nnotifySuccess({"title":"Complete", message:`Data saved`});\nnotifyWarning({title:"Careful", message:"Check fields"});\n', targets: [
    { line: 2, text: '"Complete"' }, { line: 2, text: '`Data saved`' }, { line: 3, text: '"Careful"' }, { line: 3, text: '"Check fields"' },
  ] }),
  _fixture({ path: "mantine.jsx", source: 'import { notifications as toast } from "@mantine/notifications";\ntoast.show({id:"toast-id", title:"Warning", message:`Needs attention`});\ntoast.update({id:"toast-id", title:"Done", message:"Updated"});\n', targets: [
    { line: 2, text: '"Warning"' }, { line: 2, text: '`Needs attention`' }, { line: 3, text: '"Done"' }, { line: 3, text: '"Updated"' },
  ] }),
  _fixture({ path: "ambiguous-options.ts", source: 'import { notifyError } from "@/utils/notifications/notify";\nimport { notifications } from "@mantine/notifications";\nnotifyError({title:"Maybe replaced", ...options});\nnotifyError({title:"Duplicate", title:dynamic});\nnotifyError({title:"Unknown key", [key]:dynamic});\nnotifyError({["title"]:"Computed"});\nnotifyError({get title(){return "Getter";}});\nnotifications.show({...options, message:"Ambiguous"});\nnotifyError(dynamic, "Unproven second argument");\nnotifications.update({ nested: {message:"Nested"}, detail:"Details" });\n' }),
  _fixture({ path: "notification-nondisplay.ts", source: 'import { notifySuccess, notifyError } from "@/utils/notifications/notify";\nimport { notifications } from "@mantine/notifications";\nnotifySuccess(t`Saved`);\nnotifyError({title: i18n._(msg`Error`), message: dynamic, detail: "Technical detail"});\nnotifyError({id:"row", value:"kind", label:"Internal label"});\nnotifySuccess(`Item ${id}`);\nnotifyError({title:"https://example.com", message:"!?"});\nnotifySuccess("42");\nnotifications.show({message: "alice@example.com"});\nnotifications.dismiss("Dismissed");\nconsole.log("Log");\nthrow new Error("Not displayed");\n' }),
  _fixture({ path: "notification-unrelated.ts", source: 'import { notifyError as fail } from "other";\nimport { notifications } from "other";\nfail("Unrelated");\nnotifications.show({title:"Unrelated"});\nother.notifyError("Other receiver");\nconst notifySuccess = () => {};\nnotifySuccess("Local");\n' }),
  _fixture({ path: "shadow-notification.ts", source: 'import { notifyError, notifySuccess } from "@/utils/notifications/notify";\nimport { notifications } from "@mantine/notifications";\nfunction f(notifyError: any, notifications: any) { notifyError("Shadowed"); notifications.update({title:"Shadowed"}); }\nnotifySuccess?.("Optional");\nnotifications?.show({message:"Optional"});\nnotifications["show"]({message:"Computed"});\n' }),
  _fixture({ path: "disable.tsx", source: '// oxlint-disable-next-line avandar/translated-display-copy -- Vendor protocol name\nconst a = <span>Vendor</span>;\nconst b = <span>Vendor</span>;\n', targets: [{ line: 3, text: "Vendor", last: true }] }),
];
let guidedPasses: ReturnType<typeof lintGuidedFixtures> | undefined;
const getGuidedPasses = () => {
  return guidedPasses ??= lintGuidedFixtures({ ruleName: RULE_NAME, fixtures });
};
describeRuleFixtures({
  ruleName: RULE_NAME,
  pageName: RULE_NAME,
  fixtures,
  guidedPasses: getGuidedPasses,
});
it("reports exact byte spans and preserves sources on all three passes", async () => {
  const passes = await getGuidedPasses();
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
        expect(bytes.subarray(span.offset, span.offset + span.length)
          .toString("utf8")).toBe(target.text);
        if (target.column !== undefined) {
          expect(span.column).toBe(target.column);
        }
      });
    });
  });
});
