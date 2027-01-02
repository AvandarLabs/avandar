import stylelint from "stylelint";
import { expect, it } from "vitest";
import plugins from "../index";
import { noTailwindDirectives } from "../rules/no-tailwind-directives";

const RULE = "avandar/no-tailwind-directives";

it("reports each Tailwind at-keyword without fixing it", async () => {
  const code =
    "@tailwind base;\n.item { @apply px-4; }\n@config './tailwind.js';\n@screen md { a { color: red; } }\n";
  const config = { plugins, rules: { [RULE]: true } };
  const first = await stylelint.lint({ code, config, fix: true });
  const second = await stylelint.lint({ code: first.code!, config, fix: true });
  const warnings = first.results[0]!.warnings;
  expect(
    warnings.map((w) => {
      return [w.rule, w.line, w.column, w.endColumn];
    }),
  ).toEqual([
    [RULE, 1, 1, 10],
    [RULE, 2, 9, 15],
    [RULE, 3, 1, 8],
    [RULE, 4, 1, 8],
  ]);
  expect(
    warnings.map((w) => {
      return w.text;
    }),
  ).toEqual(
    ["tailwind", "apply", "config", "screen"].map((name) => {
      return expect.stringMatching(
        new RegExp(
          `avlint-ts-039:.*This stylesheet uses @${name}.*\\(${RULE}\\)$`,
        ),
      );
    }),
  );
  expect(first.code).toBe(code);
  expect(second.code).toBe(code);
  expect(second.results[0]!.warnings).toHaveLength(4);
  expect(noTailwindDirectives.rule.meta.fixable).toBeUndefined();
});

it("ignores unrelated CSS and honors only the reasoned next line", async () => {
  const code = `@import "./normal.css";
@layer base { a { content: "@apply"; } }
@value color: red;
@media screen { a { color: red; } }
/* @tailwind utilities; */
/* stylelint-disable-next-line avandar/no-tailwind-directives -- Required entry dependency */
@tailwind base;
@tailwind utilities;
`;
  const result = await stylelint.lint({
    code,
    config: { plugins, rules: { [RULE]: true } },
  });
  expect(
    result.results[0]!.warnings.map((w) => {
      return w.line;
    }),
  ).toEqual([8]);
});
