import { describe, expect, it } from "vitest";
import { getAvandarRulesMissingDisableReasonFromComment } from "./getAvandarRulesMissingDisableReasonFromComment";

describe("getAvandarRulesMissingDisableReasonFromComment", () => {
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
      getAvandarRulesMissingDisableReasonFromComment({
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
      getAvandarRulesMissingDisableReasonFromComment({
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
      getAvandarRulesMissingDisableReasonFromComment({
        comment,
        engine: "native",
      }),
    ).toEqual(["avandar/error-class-suffix"]);
  });

  it("splits native rule names on spaces as well as commas", () => {
    expect(
      getAvandarRulesMissingDisableReasonFromComment({
        comment:
          " oxlint-disable-next-line no-console avandar/error-class-suffix",
        engine: "native",
      }),
    ).toEqual(["avandar/error-class-suffix"]);
  });

  it("ignores rule names that only match the namespace case-insensitively", () => {
    expect(
      getAvandarRulesMissingDisableReasonFromComment({
        comment: " eslint-disable AVANDAR/error-class-suffix",
        engine: "native",
      }),
    ).toEqual([]);
  });

  it("returns only the Avandar rules from a mixed rule list", () => {
    expect(
      getAvandarRulesMissingDisableReasonFromComment({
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
        getAvandarRulesMissingDisableReasonFromComment({
          comment,
          engine: "css",
        }),
      ).toEqual(isMissing ? ["avandar/canonical-block-comments"] : []);
    },
  );
});
