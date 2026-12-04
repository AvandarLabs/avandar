import { describe, expect, it } from "vitest";
import {
  getAvandarRulesMissingDisableReasonFromComment,
  getRulesMissingDisableReasonFromComment,
} from "./getRulesMissingDisableReasonFromComment";

describe("getRulesMissingDisableReasonFromComment", () => {
  it.each([
    " oxlint-disable-next-line avandar/error-class-suffix",
    " eslint-disable-line avandar/error-class-suffix ",
    " eslint-disable avandar/error-class-suffix ",
    " oxlint-disable-next-line avandar/error-class-suffix --",
    " oxlint-disable-next-line avandar/error-class-suffix -- ",
    " oxlint-disable-next-line avandar/error-class-suffix -- \t ",
    " oxlint-disable-next-line avandar/error-class-suffix -- ...",
    " oxlint-disable-next-line avandar/error-class-suffix -- `-`!?",
    "\n  eslint-disable avandar/error-class-suffix\n  --\n",
  ])("reports a native disable without a meaningful reason: %j", (comment) => {
    expect(
      getRulesMissingDisableReasonFromComment({
        comment,
        engine: "native",
      }),
    ).toEqual(["avandar/error-class-suffix"]);
  });

  it.each([
    " oxlint-disable-next-line avandar/error-class-suffix -- Public API name",
    " eslint-disable avandar/error-class-suffix -- 3rd-party contract",
    " eslint-disable avandar/error-class-suffix -- Déjà nommé",
    " eslint-disable avandar/error-class-suffix --- Wire format name",
    " eslint-disable avandar/error-class-suffix ----\tWire format name",
    "\n  eslint-disable avandar/error-class-suffix\n  -- The class name is\n  part of a wire format.\n",
    " eslint-disable-next-line no-console",
    " eslint-disable",
    " eslint-enable avandar/error-class-suffix",
    " Explains eslint-disable avandar/error-class-suffix in prose",
    "* eslint-disable avandar/error-class-suffix",
    " eslint-disable-next-lines avandar/error-class-suffix",
    " stylelint-disable avandar/canonical-block-comments",
  ])("accepts a comment that needs no reason or has one: %j", (comment) => {
    expect(
      getRulesMissingDisableReasonFromComment({
        comment,
        engine: "native",
      }),
    ).toEqual([]);
  });

  it.each([
    " eslint-disable avandar/error-class-suffix --- ",
    " eslint-disable avandar/error-class-suffix--no separator space",
  ])("names only the rule when a separator is malformed: %j", (comment) => {
    expect(
      getRulesMissingDisableReasonFromComment({
        comment,
        engine: "native",
      }),
    ).toEqual(["avandar/error-class-suffix"]);
  });

  it("splits native rule names on spaces as well as commas", () => {
    expect(
      getRulesMissingDisableReasonFromComment({
        comment:
          " oxlint-disable-next-line no-console avandar/error-class-suffix",
        engine: "native",
      }),
    ).toEqual(["avandar/error-class-suffix"]);
  });

  it("ignores rule names that only match the namespace case-insensitively", () => {
    expect(
      getRulesMissingDisableReasonFromComment({
        comment: " eslint-disable AVANDAR/error-class-suffix",
        engine: "native",
      }),
    ).toEqual([]);
  });

  it("returns only the Avandar rules from a mixed rule list", () => {
    expect(
      getRulesMissingDisableReasonFromComment({
        comment:
          " eslint-disable no-console, avandar/error-class-suffix,\n  avandar/private-helper-prefix",
        engine: "native",
      }),
    ).toEqual(["avandar/error-class-suffix", "avandar/private-helper-prefix"]);
  });

  it.each([
    ["stylelint-disable avandar/canonical-block-comments", true],
    ["stylelint-disable-line avandar/canonical-block-comments --", true],
    ["stylelint-disable-next-line avandar/canonical-block-comments -- ;", true],
    [
      "stylelint-disable-next-line avandar/canonical-block-comments -- Vendor markup",
      false,
    ],
    ["eslint-disable avandar/canonical-block-comments", false],
    ["stylelint-disable color-named", false],
    ["stylelint-disable avandar/canonical-block-comments --- Vendor", false],
  ])(
    "reports the rule only for a Stylelint disable without a meaningful reason: %j",
    (comment, isMissing) => {
      expect(
        getRulesMissingDisableReasonFromComment({
          comment,
          engine: "css",
        }),
      ).toEqual(isMissing ? ["avandar/canonical-block-comments"] : []);
    },
  );
});

describe("getRulesMissingDisableReasonFromComment with ruleNames", () => {
  const ruleNames = [
    "max-lines",
    "eslint-js/max-lines",
    "import/no-default-export",
    "func-style",
    "react/no-multi-comp",
    "vitest/expect-expect",
    "typescript/no-explicit-any",
    "typescript/explicit-module-boundary-types",
  ];

  function _getNativeRules(comment: string): string[] {
    return getRulesMissingDisableReasonFromComment({
      comment,
      engine: "native",
      ruleNames,
    });
  }

  it.each(ruleNames)("reports a bare disable of the listed %s", (ruleName) => {
    expect(_getNativeRules(` oxlint-disable-next-line ${ruleName}`)).toEqual([
      ruleName,
    ]);
    expect(_getNativeRules(` eslint-disable ${ruleName} --`)).toEqual([
      ruleName,
    ]);
  });

  it.each(ruleNames)(
    "accepts a reasoned disable of the listed %s",
    (ruleName) => {
      expect(
        _getNativeRules(` oxlint-disable-next-line ${ruleName} -- Wire format`),
      ).toEqual([]);
    },
  );

  it.each([
    " oxlint-disable-next-line typescript/no-unused-vars",
    " eslint-disable no-console",
    " oxlint-disable-next-line max-lines-per-function",
    " oxlint-disable-next-line typescript/no-explicit-any-extra",
    " oxlint-disable-next-line NO-EXPLICIT-ANY",
    " oxlint-disable-next-line typescript/no-explicit-any/extra",
  ])("leaves an unlisted rule out of scope: %j", (comment) => {
    expect(_getNativeRules(comment)).toEqual([]);
  });

  it.each([
    ["@typescript-eslint/no-explicit-any"],
    ["no-explicit-any"],
    ["eslint/max-lines"],
    ["import-x/no-default-export"],
    ["no-default-export"],
    ["eslint/func-style"],
    ["no-multi-comp"],
    ["jest/expect-expect"],
    ["@typescript-eslint/explicit-module-boundary-types"],
  ])("reports an alias Oxlint resolves to a listed rule: %s", (alias) => {
    expect(_getNativeRules(` oxlint-disable-next-line ${alias}`)).toEqual([
      alias,
    ]);
  });

  it("matches a JavaScript plugin rule only by its exact name", () => {
    const pluginRuleNames = ["eslint-js/max-lines"];
    expect(
      getRulesMissingDisableReasonFromComment({
        comment: " oxlint-disable max-lines, eslint/max-lines",
        engine: "native",
        ruleNames: pluginRuleNames,
      }),
    ).toEqual([]);
  });

  it("names only the listed and Avandar rules of a several-rule directive", () => {
    expect(
      _getNativeRules(
        " eslint-disable no-console, typescript/no-explicit-any,\n  avandar/error-class-suffix typescript/no-unused-vars",
      ),
    ).toEqual(["typescript/no-explicit-any", "avandar/error-class-suffix"]);
  });

  it("checks only Avandar rules without the option", () => {
    expect(
      getRulesMissingDisableReasonFromComment({
        comment: " oxlint-disable-next-line typescript/no-explicit-any",
        engine: "native",
      }),
    ).toEqual([]);
  });

  it.each([
    ["stylelint-disable color-named", ["color-named"]],
    ["stylelint-disable-next-line color-named --", ["color-named"]],
    [
      "stylelint-disable color-no-hex, color-named, avandar/other",
      ["color-named", "avandar/other"],
    ],
    ["stylelint-disable-next-line color-named -- Brand palette", []],
    ["stylelint-disable color-no-hex", []],
    ["stylelint-disable scss/color-named", []],
  ])(
    "reports a listed Stylelint rule only by its exact name: %j",
    (comment, expectedRuleNames) => {
      expect(
        getRulesMissingDisableReasonFromComment({
          comment,
          engine: "css",
          ruleNames: ["color-named"],
        }),
      ).toEqual(expectedRuleNames);
    },
  );
});

it("keeps the deprecated Avandar-only name as an alias", () => {
  const options = {
    comment: " oxlint-disable-next-line typescript/no-explicit-any",
    engine: "native" as const,
    ruleNames: ["typescript/no-explicit-any"],
  };
  expect(getAvandarRulesMissingDisableReasonFromComment(options)).toEqual(
    getRulesMissingDisableReasonFromComment(options),
  );
  expect(getAvandarRulesMissingDisableReasonFromComment(options)).toEqual([
    "typescript/no-explicit-any",
  ]);
});
