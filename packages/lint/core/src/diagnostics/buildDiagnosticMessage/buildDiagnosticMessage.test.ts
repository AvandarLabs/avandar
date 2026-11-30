import { describe, expect, it } from "vitest";
import { buildDiagnosticMessage } from "./buildDiagnosticMessage";

describe("buildDiagnosticMessage", () => {
  it("joins the rule ID, requirement, fact, and objective as sentences", () => {
    expect(
      buildDiagnosticMessage({
        ruleId: "avlint-common-025",
        requirement: "Avandar rule disables need a reason",
        fact: "This disable of {{rules}} gives none.",
        objective: "Add ` -- <why>` after the rule names",
      }),
    ).toBe(
      "avlint-common-025: Avandar rule disables need a reason. This disable of {{rules}} gives none. Add ` -- <why>` after the rule names.",
    );
  });

  it("appends the rule page only when the repair branches", () => {
    expect(
      buildDiagnosticMessage({
        ruleId: "avlint-ts-033",
        requirement: "One component per file",
        fact: "`Card` is the second component here",
        objective: "Move it or merge it",
        rulePagePath: "packages/lint/docs/rules/one-component-per-file.md",
      }),
    ).toBe(
      "avlint-ts-033: One component per file. `Card` is the second component here. Move it or merge it. See packages/lint/docs/rules/one-component-per-file.md.",
    );
  });

  it("keeps terminal question and exclamation marks", () => {
    expect(
      buildDiagnosticMessage({
        ruleId: "avlint-ts-001",
        requirement: "Is this needed?",
        fact: "It is unused!",
        objective: "Remove it",
      }),
    ).toBe("avlint-ts-001: Is this needed? It is unused! Remove it.");
  });

  it.each([
    [{ ruleId: "ts-001" }, "canonical rule ID"],
    [{ requirement: "  " }, "requirement"],
    [{ fact: "" }, "fact"],
    [{ objective: "\n" }, "objective"],
    [{ rulePagePath: "/abs/rule.md" }, "documentation path"],
    [{ rulePagePath: "docs/other.md" }, "documentation path"],
  ])("rejects an invalid part: %o", (override, expectedError) => {
    expect(() => {
      return buildDiagnosticMessage({
        ruleId: "avlint-ts-001",
        requirement: "Requirement",
        fact: "Fact",
        objective: "Objective",
        ...override,
      });
    }).toThrow(expectedError);
  });
});
