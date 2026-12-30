import { describe, expect, it } from "vitest";
import { clarificationAnswerToLine } from "$/utils/chat/clarificationAnswerFormat";
import { CaseDesignKickoff } from "@/components/ChatPanel/CaseDesignKickoff/CaseDesignKickoff";
import { getTypedTextFromUserMessage } from "@/components/ChatPanel/conversationLanguage/getTypedTextFromUserMessage/getTypedTextFromUserMessage";
import { DiscoveryContinuationMessage } from "@/components/ChatPanel/DiscoveryContinuationMessage/DiscoveryContinuationMessage";

describe("getTypedTextFromUserMessage", () => {
  it("keeps an ordinary message as it is", () => {
    expect(getTypedTextFromUserMessage("cuantas solicitudes hubo?")).toBe(
      "cuantas solicitudes hubo?",
    );
  });

  it("returns the words typed into a clarification card", () => {
    const line = clarificationAnswerToLine({
      kind: "custom",
      text: "solo las de Bogotá",
    });
    expect(getTypedTextFromUserMessage(line)).toBe("solo las de Bogotá");
  });

  it.each([
    [
      "a clicked option",
      clarificationAnswerToLine({ kind: "preset", value: "In review" }),
    ],
    [
      "none of the options",
      clarificationAnswerToLine({ kind: "none_of_above" }),
    ],
    [
      "an automatically matched answer",
      DiscoveryContinuationMessage.toModelContent(
        clarificationAnswerToLine({ kind: "preset", value: "New York" }),
      ),
    ],
    [
      "a page change",
      "[View changed: app=dashboards; route=/a/dashboards; dataset=none; dashboard=none]",
    ],
    ["the hidden wizard line", CaseDesignKickoff.CONTENT],
    ["any other bracketed line", "[The local discovery lookup failed.]"],
    ["a blank message", "  "],
  ])("has no typed text for %s", (_name, content) => {
    expect(getTypedTextFromUserMessage(content)).toBeUndefined();
  });
});
