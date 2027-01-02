import { expect, it } from "vitest";
import { lintGuidedFixtures } from "./OxlintRuleTestHelpers";

const styleMessage =
  "avlint-ts-039: Keep static styles in CSS Modules. This inline style object is entirely static. Move it to a CSS Module or an equivalent Mantine prop. See packages/lint/docs/rules/static-ui-styles.md.";
const classMessage =
  "avlint-ts-039: Avoid Tailwind utilities. This class token is a Tailwind utility. Replace it with an equivalent CSS Module or Mantine prop. See packages/lint/docs/rules/static-ui-styles.md.";
const bases =
  "transition-colors text-neutral-600 space-x-2 w-full text-left shrink-0 font-medium leading-tight min-h-4 min-w-4 items-center justify-between gap-2 p-4 px-4 py-2 mt-2 bg-blue-500 text-white rounded-md".split(
    " ",
  );
const tokens = bases.flatMap((base) => {
  return [
    base,
    ...["hover:", "focus:", "sm:", "md:"].map((prefix) => {
      return prefix + base;
    }),
  ];
});
const negativeAttributes = [
  "style={{ color: true }}",
  "style={{ color: null }}",
  "style={{ width: Infinity }}",
  "style={{ get color() { return 'red'; } }}",
  'className="hover:focus:w-full sm:unknown"',
  "style={{}}",
  "styles={{ root: {} }}",
  "style={{ [key]: 1 }}",
  "style={{ width, flex: 1 }}",
  "style={{ ...other }}",
  "styles={{ root: () => 1 }}",
  "style={{ width: getWidth() }}",
  "style={{ width: flag ? 1 : 2 }}",
  "className={css.box}",
  'className="flex"',
  'className="logo-w-full w-fullish"',
  "className={`w-full ${value}`}",
  'className="w&#45;full"',
  'className={"w-\\u0066ull"}',
  'p="md"',
];
type StyleFixture = {
  path: string;
  source: string;
  reports: string[];
  targets: string[];
  last?: boolean;
};
const fixtures: StyleFixture[] = [
  {
    path: "style.tsx",
    source:
      "const view = <Box style={{ flex: 1 }} styles={{ root: { width: -2, color: `red` } }} />;\n",
    reports: [`1: ${styleMessage}`, `1: ${styleMessage}`],
    targets: ["style", "styles"],
  },
  {
    path: "tokens.tsx",
    source: `const view = <Box className="${tokens.join(" \t")}" />;\n`,
    reports: tokens.map(() => {
      return `1: ${classMessage}`;
    }),
    targets: tokens,
  },
  {
    path: "mixed.tsx",
    source:
      'const view = <Box style={{ flex: 1 }} className="logo w-full text-left" />;\n',
    reports: [`1: ${styleMessage}`, `1: ${classMessage}`, `1: ${classMessage}`],
    targets: ["style", "w-full", "text-left"],
  },
  {
    path: "template.tsx",
    source:
      'const view = <Box className={`w-full\ntext-left`} style={{ width: +2, color: "red" }} />;\n',
    reports: [`1: ${classMessage}`, `2: ${classMessage}`, `2: ${styleMessage}`],
    targets: ["w-full", "text-left", "style"],
  },
  {
    path: "whitespace.tsx",
    source:
      'const view = <Box className="w-full\ttext-left\npx-4\fpy-2\rmt-2" />;\n',
    reports: [
      `1: ${classMessage}`,
      `1: ${classMessage}`,
      `2: ${classMessage}`,
      `2: ${classMessage}`,
      `3: ${classMessage}`,
    ],
    targets: ["w-full", "text-left", "px-4", "py-2", "mt-2"],
  },
  {
    path: "disable.tsx",
    source:
      "// oxlint-disable-next-line avandar/static-ui-styles -- External styling contract\nconst a = <Box style={{ width: 1 }} />;\nconst b = <Box style={{ width: 2 }} />;\n",
    reports: [`3: ${styleMessage}`],
    targets: ["style"],
    last: true,
  },
  {
    path: "unicode.tsx",
    source: '// 🐈\r\nconst view = <Box className="w-full\ttext-left" />;\r\n',
    reports: [`2: ${classMessage}`, `2: ${classMessage}`],
    targets: ["w-full", "text-left"],
  },
  ...negativeAttributes.map((attribute, index) => {
    return {
      path: `negative-${index}.tsx`,
      source: `const view = <Box ${attribute} />;\n`,
      reports: [],
      targets: [],
    };
  }),
  {
    path: "negative.tsx",
    source:
      'const view = <Box p="md" styles={{ root: { width, flex: 1 } }} className={css.box} />;\nconst other = <Box style={{ [key]: 1 }} styles={{ ...other }} className="flex logo-w-full w-fullish" />;\nconst x = <Box style={{}} styles={{ root: () => 1 }} className={`w-full ${x}`} />;\n',
    reports: [],
    targets: [],
  },
];
function _assertFixtureTargetSpans({
  fixture,
  reports,
}: Readonly<{
  fixture: (typeof fixtures)[number];
  reports: Awaited<
    ReturnType<typeof lintGuidedFixtures>
  >[number]["output"]["diagnostics"];
}>): void {
  let cursor = 0;
  fixture.targets.forEach((target, index) => {
    const start =
      "last" in fixture && fixture.last
        ? fixture.source.lastIndexOf(target)
        : fixture.source.indexOf(target, cursor);
    expect(start, `${fixture.path}: ${target}`).toBeGreaterThanOrEqual(0);
    const span = reports[index]!.labels[0]!.span;
    expect(span).toMatchObject({
      offset: Buffer.byteLength(fixture.source.slice(0, start)),
      length: Buffer.byteLength(target),
    });
    expect(span.line).toBe(Number(fixture.reports[index]!.split(":")[0]));
    expect(reports[index]!.severity).toBe("error");
    expect(reports[index]!.code).toBe("avandar(static-ui-styles)");
    cursor = start + target.length;
  });
}

function _assertFixtureReport({
  fixture,
  output,
  sources,
}: Readonly<{
  fixture: (typeof fixtures)[number];
  output: Awaited<ReturnType<typeof lintGuidedFixtures>>[number]["output"];
  sources: Awaited<ReturnType<typeof lintGuidedFixtures>>[number]["sources"];
}>): void {
  const bytes = Buffer.from(fixture.source);
  expect(sources.get(fixture.path)).toEqual(bytes);
  const reports = output.diagnostics.filter((diagnostic) => {
    return diagnostic.filename === fixture.path;
  });
  expect(
    reports
      .map((diagnostic) => {
        return diagnostic.message;
      })
      .sort(),
  ).toEqual(
    fixture.reports
      .map((report) => {
        return report.slice(3);
      })
      .sort(),
  );
  const actual = reports.map((diagnostic) => {
    const span = diagnostic.labels[0]!.span;
    return bytes.subarray(span.offset, span.offset + span.length).toString();
  });
  expect(actual).toEqual(fixture.targets);
  _assertFixtureTargetSpans({ fixture, reports });
}

let passes: ReturnType<typeof lintGuidedFixtures> | undefined;
it("reports each exact span and leaves sources unchanged", async () => {
  passes ??= lintGuidedFixtures({ ruleName: "static-ui-styles", fixtures });
  (await passes).forEach(({ output, sources }) => {
    fixtures.forEach((fixture) => {
      _assertFixtureReport({ fixture, output, sources });
    });
  });
});
