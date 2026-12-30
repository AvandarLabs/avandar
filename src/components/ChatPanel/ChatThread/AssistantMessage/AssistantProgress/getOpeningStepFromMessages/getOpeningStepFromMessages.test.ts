import { describe, expect, it } from "vitest";
import { ChatActionRecord } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { DiscoveryContinuationMessage } from "@/components/ChatPanel/DiscoveryContinuationMessage/DiscoveryContinuationMessage";
import { getOpeningStepFromMessages } from "./getOpeningStepFromMessages";
import type { TranscriptMessage } from "@/components/ChatPanel/ChatThread/ChatThread.types";

type MessageOptions = Readonly<{
  text: string;
  metadata?: TranscriptMessage["metadata"];
}>;

function _makeUserMessage(options: MessageOptions): TranscriptMessage {
  const { text, metadata } = options;
  return { role: "user", content: [{ type: "text", text }], metadata };
}

const EMPTY_REPLY: TranscriptMessage = { role: "assistant", content: [] };
const QUESTION = _makeUserMessage({ text: "How many cases?" });
const ANSWER = _makeUserMessage({
  text: "[Clarification answer: North]",
  metadata: ChatActionRecord.toMetadata({
    version: 1,
    kind: "clarification-answer",
    question: "Which region?",
    answer: { kind: "picked", text: "North" },
  }),
});
const AUTOMATIC_MATCH = _makeUserMessage({
  text: "[Clarification answer: North]",
  metadata: DiscoveryContinuationMessage.metadata,
});
const DIFFERENT_LOOKUP = _makeUserMessage({
  text: "[The local discovery lookup failed.]",
  metadata: ChatActionRecord.toMetadata({
    version: 1,
    kind: "different-lookup",
  }),
});
const FIX_FAILED_QUERY = _makeUserMessage({
  text: "That query failed.",
  metadata: ChatActionRecord.toMetadata({
    version: 1,
    kind: "fix-failed-query",
  }),
});
const VIEW_CHANGE = _makeUserMessage({
  text: "[View changed: app=other; route=/acme; dataset=none; dashboard=none]",
  metadata: ChatViewEvent.metadata,
});

describe("getOpeningStepFromMessages", () => {
  it.each([
    ["using-answer", ANSWER],
    ["found-match", AUTOMATIC_MATCH],
    ["looking-another-way", DIFFERENT_LOOKUP],
    ["fixing-error", FIX_FAILED_QUERY],
    ["working-on-question", QUESTION],
  ])("opens with %s", (step, userMessage) => {
    expect(
      getOpeningStepFromMessages({
        messages: [userMessage, EMPTY_REPLY],
        index: 1,
        sessionKind: "data",
      }),
    ).toBe(step);
  });

  it("opens an ordinary message in the wizard with the case type", () => {
    expect(
      getOpeningStepFromMessages({
        messages: [QUESTION, EMPTY_REPLY],
        index: 1,
        sessionKind: "case-design",
      }),
    ).toBe("working-on-case-type");
  });

  it("looks past a view change to what the user did", () => {
    expect(
      getOpeningStepFromMessages({
        messages: [ANSWER, VIEW_CHANGE, EMPTY_REPLY],
        index: 2,
        sessionKind: "data",
      }),
    ).toBe("using-answer");
  });

  it("ignores what the user did after the reply", () => {
    expect(
      getOpeningStepFromMessages({
        messages: [QUESTION, EMPTY_REPLY, ANSWER],
        index: 1,
        sessionKind: "data",
      }),
    ).toBe("working-on-question");
  });
});
