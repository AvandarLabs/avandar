import { expect, it } from "vitest";
import { lintCommentCases } from "./lintCommentCases";

const DETACHED_HEADERS: ReadonlyArray<
  readonly [label: string, source: string, line: number]
> = [
  [
    "before an import",
    "/* Context. */\n\nimport 'setup';\n/** Reads. */\nexport function read() {}",
    1,
  ],
  [
    "after imports",
    "import 'setup';\n/** Context. */\n\n/** Reads. */\nexport function read() {}",
    2,
  ],
  [
    "local named export",
    "/* Context. */\n\nconst local = 1;\nexport { local as read };",
    1,
  ],
  [
    "named default export",
    "/* Context. */\n\nexport default function read() {}",
    1,
  ],
  ["CRLF", "/* Context. */\r\n\r\nexport type read = number;", 1],
];
const ACCEPTED_SOURCES: ReadonlyArray<
  readonly [label: string, source: string, filename: string]
> = [
  ["attached comment", "/** Reads. */\nexport function read() {}", "read.ts"],
  [
    "header in collection",
    "/* Context. */\n\nexport const other = 1;",
    "read.ts",
  ],
  [
    "re-export without local declaration",
    "/* Context. */\n\nexport { read } from './other';",
    "read.ts",
  ],
  [
    "nested namesake",
    "/* Context. */\n\nexport namespace Other { export const read = 1; }",
    "read.ts",
  ],
  [
    "legal and tool comments",
    "/*! Copyright. */\n\n/* eslint-disable no-console */\n\nexport const read = 1;",
    "read.ts",
  ],
  [
    "local section comment",
    "const seed = 1;\n/* Section. */\n\nexport const read = seed;",
    "read.ts",
  ],
  [
    "trailing comment on import",
    "import 'setup'; /* Trailing. */\n\nexport const read = 1;",
    "read.ts",
  ],
  [
    "nested block",
    "export function read() { /* Internal. */\n\nreturn 1; }",
    "read.ts",
  ],
  [
    "test file",
    "/* Suite. */\n\nconst read = 1; export { read as 'read.test' };",
    "read.test.ts",
  ],
];
const IMPORT_LIST_COMMENT_SOURCE: string = [
  "import {",
  "  /* Aliases belonging to this import. */",
  "",
  "  read as readSource,",
  "} from 'source';",
  "/** Reads from the source. */",
  "export const read = readSource;",
].join("\n");
const LICENSE_NOTICE_SOURCE: string =
  "/**\n * @license MIT\n */\n\nexport const read = 1;";
const DEFAULT_EXPORT_ALIAS_SOURCE: string =
  "/* Context. */\n\nfunction read() {}\nexport default read;";

const readDiagnostics = lintCommentCases({
  ruleName: "no-main-export-file-header",
  cases: [
    ...DETACHED_HEADERS.map(([, source]) => {
      return { source, filename: "read.ts" };
    }),
    ...ACCEPTED_SOURCES.map(([, source, filename]) => {
      return { source, filename };
    }),
    { source: IMPORT_LIST_COMMENT_SOURCE, filename: "read.ts" },
    { source: LICENSE_NOTICE_SOURCE, filename: "read.ts" },
    { source: DEFAULT_EXPORT_ALIAS_SOURCE, filename: "read.ts" },
  ],
});

it.each(DETACHED_HEADERS)(
  "reports one detached header %s",
  (_label, source, line) => {
    const diagnostics = readDiagnostics({ source, filename: "read.ts" });
    expect(
      diagnostics.map(({ code, message, labels }) => {
        return [code, labels[0]?.span.line, message];
      }),
    ).toEqual([
      [
        "avandar(no-main-export-file-header)",
        line,
        expect.stringMatching(
          /^avlint-ts-018: .+\x60read\x60.+public-documentation\.md\.$/,
        ),
      ],
    ]);
  },
);

it.each(ACCEPTED_SOURCES)("accepts %s", (_label, source, filename) => {
  expect(readDiagnostics({ source, filename })).toEqual([]);
});

it("leaves a block comment inside an import list alone", () => {
  expect(
    readDiagnostics({
      source: IMPORT_LIST_COMMENT_SOURCE,
      filename: "read.ts",
    }),
  ).toEqual([]);
});

it("leaves an ordinary multiline license notice alone", () => {
  expect(
    readDiagnostics({ source: LICENSE_NOTICE_SOURCE, filename: "read.ts" }),
  ).toEqual([]);
});

it("finds the namesake declaration in a default export alias", () => {
  const reports = readDiagnostics({
    source: DEFAULT_EXPORT_ALIAS_SOURCE,
    filename: "read.ts",
  });
  expect(
    reports.map(({ message }) => {
      return message;
    }),
  ).toEqual([expect.stringContaining("main export `read`")]);
});
