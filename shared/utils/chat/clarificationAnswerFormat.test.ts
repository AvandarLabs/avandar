import { describe, expect, it } from "vitest";
import {
  buildClarificationAnswerLine,
  clarificationAnswerToLine,
  getClarificationAnswerFromContent,
  isClarificationAnswerLine,
  parseClarificationAnswerBody,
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
  it("returns the answer kind and display text for valid lines", () => {
    expect(
      getClarificationAnswerFromContent("[Clarification answer: North, South]"),
    ).toEqual({ kind: "preset", text: "North, South" });
    expect(
      getClarificationAnswerFromContent(
        "[Clarification answer: (custom answer: Use [foo]\nNot [bar])]",
      ),
    ).toEqual({ kind: "custom", text: "Use [foo]\nNot [bar]" });
    expect(
      getClarificationAnswerFromContent(
        "[Clarification answer: (none of the listed options)]",
      ),
    ).toEqual({ kind: "none_of_above" });
    expect(
      getClarificationAnswerFromContent(
        "[Clarification answer: New York]\n(Matched automatically to your candidate values.)",
      ),
    ).toEqual({ kind: "preset", text: "New York" });
  });

  it("returns the full preset text when the answer spans multiple lines", () => {
    const content = clarificationAnswerToLine({
      kind: "preset",
      value: "North\nSouth",
    });
    expect(getClarificationAnswerFromContent(content)).toEqual({
      kind: "preset",
      text: "North\nSouth",
    });
  });

  it.each([
    "(Matched automatically ",
    "(Matched automatically to your candidate values.) trailing text)",
  ])(
    "leaves an incomplete or extended match note as part of the message",
    (note) => {
      expect(
        parseClarificationAnswerBody(`[Clarification answer: North]\n${note}`),
      ).toBeUndefined();
    },
  );

  it.each([
    "[Clarification answer:   ]",
    "[Clarification answer: foo",
    "[Clarification answer: North]\nActually include South",
    "[Clarification answer: North]\nActually include South]",
    "[Clarification answer: North]\r\nActually include South]",
    "[Clarification answer: North] \nActually include South]",
    "[Clarification answer: (custom answer: Use [foo]\nNot bar",
    "[Clarification answer: (custom answer:   )]",
    "[Clarification answer: (custom answer: )]",
    "[Clarification answer: (custom answer: foo]",
  ])("returns undefined for malformed or unrelated content", (content) => {
    expect(getClarificationAnswerFromContent(content)).toBeUndefined();
  });
});
