import { expect, it } from "vitest";
import { getCommentDiagnostics } from "./CommentRuleTestHelpers";

it("reports once per comment token that contains U+2014", () => {
  const diagnostics = getCommentDiagnostics({
    ruleName: "no-comment-em-dash",
    source:
      "// First — second — third\nconst text = '—';\n/* Third — fourth */",
    filename: "sample.js",
  });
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
  const diagnostics = getCommentDiagnostics({
    ruleName: "no-comment-em-dash",
    filename: "sample.jsx",
    source: "const view = <div title='—'>—{`—`}{/—/.source}</div>; // A - B",
  });
  expect(diagnostics).toEqual([]);
});
