import stylelint from "stylelint";
import { describe, expect, it } from "vitest";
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
  return `avlint-common-025: Rule disables need a reason. This disable of ${rules} gives none. Add \` -- <why this exception is valid>\` after the rule names. (${RULE})`;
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

async function _getListedReports(code: string): Promise<string[]> {
  const result = await stylelint.lint({
    code,
    config: {
      plugins,
      rules: { [RULE]: [true, { ruleNames: ["color-named"] }] },
    },
  });
  return result.results[0]!.warnings.map(({ line, rule, text }) => {
    return `${line} ${rule}: ${text}`;
  });
}

/** Rule disables the `ruleNames` option adds to the checked set. */
describe("ruleNames option", () => {
  it.each([
    "/* stylelint-disable color-named */\n",
    "/* stylelint-disable-next-line color-named -- */\na { color: red; }\n",
  ])("reports a bare disable of a listed rule: %j", async (code) => {
    expect(await _getListedReports(code)).toEqual([
      `1 ${RULE}: ${_buildMessage("`color-named`")}`,
    ]);
  });

  it.each([
    "/* stylelint-disable-next-line color-named -- Brand palette */\na { color: red; }\n",
    "/* stylelint-disable color-no-hex */\n",
    "/* stylelint-disable scss/color-named */\n",
  ])("accepts a reasoned or unlisted rule disable: %j", async (code) => {
    expect(await _getListedReports(code)).toEqual([]);
  });

  it("names only the listed and Avandar rules of a several-rule directive", async () => {
    expect(
      await _getListedReports(
        "/* stylelint-disable color-no-hex, color-named, avandar/other */\n",
      ),
    ).toEqual([
      `1 ${RULE}: ${_buildMessage("`color-named`, `avandar/other`")}`,
    ]);
  });

  it("checks only Avandar rules without the option", async () => {
    expect(await _getReports("/* stylelint-disable color-named */\n")).toEqual(
      [],
    );
  });

  it("reads a single ruleNames string as a list of one name", async () => {
    const result = await stylelint.lint({
      code: "/* stylelint-disable color-named */\n",
      config: {
        plugins,
        rules: { [RULE]: [true, { ruleNames: "color-named" }] },
      },
    });
    expect(
      result.results[0]!.warnings.map(({ line, rule, text }) => {
        return `${line} ${rule}: ${text}`;
      }),
    ).toEqual([`1 ${RULE}: ${_buildMessage("`color-named`")}`]);
  });

  it("rejects a ruleNames option that is not a list of names", async () => {
    const result = await stylelint.lint({
      code: "a { color: red; }\n",
      config: { plugins, rules: { [RULE]: [true, { ruleNames: [""] }] } },
    });
    expect(
      result.results[0]!.invalidOptionWarnings.map(({ text }) => {
        return text;
      }),
    ).toEqual([`Invalid value "" for option "ruleNames" of rule "${RULE}"`]);
  });
});
