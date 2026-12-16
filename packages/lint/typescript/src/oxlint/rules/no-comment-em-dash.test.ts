import { expect, it } from "vitest";
import { lintCommentCases } from "./lintCommentCases";
import type { CommentCase } from "./lintCommentCases";

const COMMENT_DASHES_CASE: CommentCase = {
  source: "// First — second — third\nconst text = '—';\n/* Third — fourth */",
  filename: "sample.js",
};
const NON_COMMENT_DASHES_CASE: CommentCase = {
  filename: "sample.jsx",
  source: "const view = <div title='—'>—{`—`}{/—/.source}</div>; // A - B",
};

const readDiagnostics = lintCommentCases({
  ruleName: "no-comment-em-dash",
  cases: [COMMENT_DASHES_CASE, NON_COMMENT_DASHES_CASE],
});

it("reports once per comment token that contains U+2014", () => {
  const diagnostics = readDiagnostics(COMMENT_DASHES_CASE);
  expect(
    diagnostics.map(({ code, message, labels }) => {
      return [code, labels[0]?.span.line, message];
    }),
  ).toEqual(
    [1, 3].map((line) => {
      return [
        "avandar(no-comment-em-dash)",
        line,
        expect.stringMatching(
          /^avlint-common-003: .+U\+2014.+Replace.+comment-punctuation\.md\.$/,
        ),
      ];
    }),
  );
});

it("leaves strings, templates, regular expressions and JSX text alone", () => {
  const diagnostics = readDiagnostics(NON_COMMENT_DASHES_CASE);
  expect(diagnostics).toEqual([]);
});
