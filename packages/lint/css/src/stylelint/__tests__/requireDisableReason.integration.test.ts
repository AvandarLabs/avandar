import stylelint from "stylelint";
import { expect, it } from "vitest";
import plugins from "../index";

const RULE: string = "avandar/require-disable-reason";

async function _getReports(code: string): Promise<string[]> {
  const result = await stylelint.lint({
    code,
    config: { plugins, rules: { [RULE]: true } },
  });
  return result.results[0]!.warnings.map(({ line, rule, text }) => {
    return `${line} ${rule}: ${text}`;
  });
}

function _buildMessage(rules: string): string {
  return `avlint-common-025: Avandar rule disables need a reason. This disable of ${rules} gives none. Add \` -- <why this exception is valid>\` after the rule names. (${RULE})`;
}

it.each([
  "/* stylelint-disable avandar/canonical-block-comments */\na { color: red; }\n",
  "a { color: red; } /* stylelint-disable-line avandar/canonical-block-comments -- */\n",
  "/* stylelint-disable-next-line avandar/canonical-block-comments -- ; */\na { color: red; }\n",
  "/*\n  stylelint-disable avandar/canonical-block-comments\n  --\n*/\n",
])(
  "reports an Avandar disable without a meaningful reason: %j",
  async (code) => {
    expect(await _getReports(code)).toEqual([
      `1 ${RULE}: ${_buildMessage("`avandar/canonical-block-comments`")}`,
    ]);
  },
);

it("names every Avandar rule and skips other rules", async () => {
  expect(
    await _getReports(
      "a { color: red; }\n/* stylelint-disable color-named, avandar/canonical-block-comments, avandar/other */\n",
    ),
  ).toEqual([
    `2 ${RULE}: ${_buildMessage("`avandar/canonical-block-comments`, `avandar/other`")}`,
  ]);
});

it.each([
  "/* stylelint-disable-next-line avandar/canonical-block-comments -- Vendor markup */\na { color: red; }\n",
  "/*\n  stylelint-disable avandar/canonical-block-comments\n  -- Third-party\n  theme file.\n*/\n",
  "/* stylelint-disable color-named */\n",
  "/* stylelint-disable */\n",
  "/* stylelint-disable avandar/canonical-block-comments -- Vendor */\n/* stylelint-enable avandar/canonical-block-comments */\n",
  "/* Explains stylelint-disable avandar/canonical-block-comments. */\n",
])("accepts a comment that has a reason or needs none: %j", async (code) => {
  expect(await _getReports(code)).toEqual([]);
});
