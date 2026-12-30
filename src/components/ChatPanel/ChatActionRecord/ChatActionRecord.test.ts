import { describe, expect, it } from "vitest";
import { ChatActionRecord } from "./ChatActionRecord";
import type { ChatActionRecordData } from "./ChatActionRecord";

function _textContent(text: string): Array<{ type: "text"; text: string }> {
  return [{ type: "text", text }];
}

const PICKED: ChatActionRecordData = {
  version: 1,
  kind: "clarification-answer",
  question: "Which region?",
  answer: { kind: "picked", text: "North" },
};

describe("ChatActionRecord", () => {
  it.each<ChatActionRecordData>([
    PICKED,
    {
      version: 1,
      kind: "clarification-answer",
      question: "Which region?",
      answer: { kind: "typed", text: "West\nEast" },
    },
    {
      version: 1,
      kind: "clarification-answer",
      question: "Which region?",
      answer: { kind: "none-of-above" },
    },
    { version: 1, kind: "different-lookup" },
    { version: 1, kind: "fix-failed-query" },
  ])("reads back the $kind record it stored", (record) => {
    const metadata = JSON.parse(
      JSON.stringify(ChatActionRecord.toMetadata(record)),
    );

    expect(
      ChatActionRecord.getFromMessage({
        metadata,
        content: _textContent("anything"),
      }),
    ).toEqual(record);
  });

  it("reads an older stored label as a picked answer with no question", () => {
    expect(
      ChatActionRecord.getFromMessage({
        metadata: { custom: { clarificationPresetLabel: "Kings" } },
        content: _textContent("[Clarification answer: <value 1>]"),
      }),
    ).toEqual({
      version: 1,
      kind: "clarification-answer",
      answer: { kind: "picked", text: "Kings" },
    });
  });

  it.each([
    [
      "[Clarification answer: North, South]",
      { kind: "picked", text: "North, South" },
    ],
    [
      "[Clarification answer: (custom answer: West\nEast)]",
      { kind: "typed", text: "West\nEast" },
    ],
    [
      "[Clarification answer: (none of the listed options)]",
      { kind: "none-of-above" },
    ],
  ])("reads the older answer line %s with no question", (text, answer) => {
    expect(
      ChatActionRecord.getFromMessage({
        metadata: { custom: {} },
        content: _textContent(text),
      }),
    ).toEqual({ version: 1, kind: "clarification-answer", answer });
  });

  it("falls back to the answer line when the stored record is invalid", () => {
    expect(
      ChatActionRecord.getFromMessage({
        metadata: { custom: { actionRecord: { ...PICKED, version: 2 } } },
        content: _textContent("[Clarification answer: North]"),
      }),
    ).toEqual({
      version: 1,
      kind: "clarification-answer",
      answer: { kind: "picked", text: "North" },
    });
  });

  it.each(["show me cases by region", "[Clarification answer: incomplete"])(
    "finds no record in %s",
    (text) => {
      expect(
        ChatActionRecord.getFromMessage({ content: _textContent(text) }),
      ).toBeUndefined();
    },
  );

  it.each([
    ["omitted metadata", undefined],
    ["empty metadata", {}],
    ["empty custom metadata", { custom: {} }],
  ])(
    "returns undefined for an ordinary message with %s",
    (_label, metadata) => {
      expect(
        ChatActionRecord.getFromMessage({
          metadata,
          content: _textContent("show me cases by region"),
        }),
      ).toBeUndefined();
    },
  );
});
