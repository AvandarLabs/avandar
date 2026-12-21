import { describe, expect, it } from "vitest";
import {
  buildClarificationAnswerLine,
  clarificationAnswerToLine,
  isClarificationAnswerLine,
  parseClarificationAnswerBody,
  parseClarificationAnswer,
} from "$/utils/chat/clarificationAnswerFormat.ts";

describe("clarificationAnswerFormat", () => {
  it("formats each answer kind into a thread line", () => {
    expect(clarificationAnswerToLine({ kind: "none_of_above" })).toBe(
      "[Clarification answer: (none of the listed options)]",
    );
    expect(clarificationAnswerToLine({ kind: "custom", text: " West " })).toBe(
      "[Clarification answer: (custom answer: West)]",
    );
    expect(clarificationAnswerToLine({ kind: "preset", value: "US" })).toBe(
      "[Clarification answer: US]",
    );
    expect(
      clarificationAnswerToLine({ kind: "preset", value: ["N", "S"] }),
    ).toBe("[Clarification answer: N, S]");
  });

  it("builds a line from a body", () => {
    expect(buildClarificationAnswerLine("US")).toBe(
      "[Clarification answer: US]",
    );
  });

  it("detects clarification answer lines", () => {
    expect(isClarificationAnswerLine("[Clarification answer: US]")).toBe(true);
    expect(isClarificationAnswerLine("How many cases in the US?")).toBe(false);
  });

  it("parses the body back out of a line", () => {
    expect(parseClarificationAnswerBody("[Clarification answer: US]")).toBe(
      "US",
    );
    expect(parseClarificationAnswerBody("plain question")).toBeUndefined();
  });

  it("parses the body when a note line follows the answer", () => {
    expect(
      parseClarificationAnswerBody(
        "[Clarification answer: New York]\n(Matched automatically to your candidate values.)",
      ),
    ).toBe("New York");
  });
  it("parses display answers and rejects malformed bodies", () => {
    expect(parseClarificationAnswer("[Clarification answer: North, South]")).toEqual({ kind: "preset", text: "North, South" });
    expect(parseClarificationAnswer("[Clarification answer: (custom answer: Use [foo]\nNot [bar])]")).toEqual({ kind: "custom", text: "Use [foo]\nNot [bar]" });
    expect(parseClarificationAnswer("[Clarification answer: (none of the listed options)]")).toEqual({ kind: "none_of_above" });
    expect(parseClarificationAnswer("[Clarification answer:   ]")).toBeUndefined();
    expect(parseClarificationAnswer("[Clarification answer: foo")).toBeUndefined();
  });

  it.each([
    "[Clarification answer: North]\nActually include South",
    "[Clarification answer: (custom answer: Use [foo]\nNot bar",
    "[Clarification answer: (custom answer:   )]",
    "[Clarification answer: (custom answer: )]",
    "[Clarification answer: (custom answer: foo]",
  ])("does not parse malformed or unrelated content", (content) => {
    expect(parseClarificationAnswer(content)).toBeUndefined();
  });

});
