import stylelint from "stylelint";
import { expect, it } from "vitest";
import plugins from "../index";

const RULE: string = "avandar/no-comment-em-dash";

it("reports one guided warning per CSS comment and preserves source in fix mode", async () => {
  const code = "/* First — second — third */\na { color: red; /* A — B */ }";
  const result = await stylelint.lint({
    code,
    fix: true,
    config: { plugins, rules: { [RULE]: true } },
  });
  expect(result.code).toBe(code);
  expect(
    result.results[0]?.warnings.map(({ line, rule, text }) => {
      return [line, rule, text];
    }),
  ).toEqual(
    [1, 2].map((line) => {
      return [
        line,
        RULE,
        expect.stringMatching(
          /^avlint-common-003: .+U\+2014.+Replace.+comment-punctuation\.md\./,
        ),
      ];
    }),
  );
});

it("leaves CSS strings and URLs containing U+2014 alone", async () => {
  const result = await stylelint.lint({
    code: '/* A - B */ a { content: "—"; background: url(—/*literal*/.png); }',
    config: { plugins, rules: { [RULE]: true } },
  });
  expect(result.results[0]?.warnings).toEqual([]);
});

it("reports comments embedded in a selector or declaration value", async () => {
  const result = await stylelint.lint({
    code: "a/* A — B */.active { color: rgb(0 /* C — D */ 0 0); }",
    config: { plugins, rules: { [RULE]: true } },
  });
  expect(
    result.results[0]?.warnings.map(({ column, rule }) => {
      return [column, rule];
    }),
  ).toEqual([
    [2, RULE],
    [36, RULE],
  ]);
});
