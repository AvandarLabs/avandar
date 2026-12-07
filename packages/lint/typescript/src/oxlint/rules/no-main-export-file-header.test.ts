import { expect, it } from "vitest";
import { getCommentDiagnostics } from "./CommentRuleTestHelpers";

it.each([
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
])("reports one detached header %s", (_label, source, line) => {
  const diagnostics = getCommentDiagnostics({
    ruleName: "no-main-export-file-header",
    filename: "read.ts",
    source,
  });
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
});

it.each([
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
])("accepts %s", (_label, source, filename) => {
  expect(
    getCommentDiagnostics({
      ruleName: "no-main-export-file-header",
      source,
      filename,
    }),
  ).toEqual([]);
});

it("leaves a block comment inside an import list alone", () => {
  const source = [
    "import {",
    "  /* Aliases belonging to this import. */",
    "",
    "  read as readSource,",
    "} from 'source';",
    "/** Reads from the source. */",
    "export const read = readSource;",
  ].join("\n");
  expect(
    getCommentDiagnostics({
      ruleName: "no-main-export-file-header",
      filename: "read.ts",
      source,
    }),
  ).toEqual([]);
});

it("leaves an ordinary multiline license notice alone", () => {
  const source = "/**\n * @license MIT\n */\n\nexport const read = 1;";
  expect(
    getCommentDiagnostics({
      ruleName: "no-main-export-file-header",
      filename: "read.ts",
      source,
    }),
  ).toEqual([]);
});

it("finds the namesake declaration in a default export alias", () => {
  const source = "/* Context. */\n\nfunction read() {}\nexport default read;";
  const reports = getCommentDiagnostics({
    ruleName: "no-main-export-file-header",
    filename: "read.ts",
    source,
  });
  expect(
    reports.map(({ message }) => {
      return message;
    }),
  ).toEqual([expect.stringContaining("main export `read`")]);
});
