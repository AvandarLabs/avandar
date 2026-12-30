import { describe, expect, it } from "vitest";
import { ChatActionRecord } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { DiscoveryContinuationMessage } from "@/components/ChatPanel/DiscoveryContinuationMessage/DiscoveryContinuationMessage";
import { isReplyCoveredByAnswer } from "./isReplyCoveredByAnswer";
import type { TranscriptMessage } from "@/components/ChatPanel/ChatThread/ChatThread.types";

const QUESTION = "Which region?";

type MessageOptions = Readonly<{
  text: string;
  metadata?: TranscriptMessage["metadata"];
}>;

function _makeUserMessage(options: MessageOptions): TranscriptMessage {
  const { text, metadata } = options;
  return { role: "user", content: [{ type: "text", text }], metadata };
}

function _makeReply(text: string): TranscriptMessage {
  return { role: "assistant", content: [{ type: "text", text }] };
}

const ANSWER = _makeUserMessage({
  text: "[Clarification answer: North]",
  metadata: ChatActionRecord.toMetadata({
    version: 1,
    kind: "clarification-answer",
    question: QUESTION,
    answer: { kind: "picked", text: "North" },
  }),
});
const OLDER_ANSWER = _makeUserMessage({
  text: "[Clarification answer: North]",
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

function _isCovered(
  reply: TranscriptMessage,
  ...after: readonly TranscriptMessage[]
): boolean {
  return isReplyCoveredByAnswer({
    messages: [_makeUserMessage({ text: "show cases" }), reply, ...after],
    index: 1,
  });
}

function _countAssistantRowReads(pairCount: number): number {
  const rawMessages = Array.from({ length: pairCount }, (_unused, index) => {
    return [
      _makeUserMessage({ text: `Question ${index}` }),
      _makeReply(`Answer ${index}`),
    ];
  }).flat();
  let reads = 0;
  const trackedMessages = new Proxy(rawMessages, {
    get: (target, property, receiver) => {
      if (typeof property === "string" && /^\d+$/.test(property)) {
        reads += 1;
      }
      return Reflect.get(target, property, receiver);
    },
  });
  Array.from({ length: pairCount }, (_unused, pairIndex) => {
    return isReplyCoveredByAnswer({
      messages: trackedMessages,
      index: pairIndex * 2 + 1,
    });
  });
  return reads;
}

describe("isReplyCoveredByAnswer", () => {
  it.each([
    ["an answer", ANSWER],
    ["an older answer", OLDER_ANSWER],
    ["an automatic match", AUTOMATIC_MATCH],
    ["a request for a different lookup", DIFFERENT_LOOKUP],
  ])("covers a blank reply before %s", (_label, answer) => {
    expect(_isCovered(_makeReply(" \n"), answer)).toBe(true);
  });

  it("covers a reply that only repeats the answered question", () => {
    expect(_isCovered(_makeReply(` ${QUESTION}\n`), ANSWER)).toBe(true);
  });

  it("looks past a view change to the answer", () => {
    expect(_isCovered(_makeReply(QUESTION), VIEW_CHANGE, ANSWER)).toBe(true);
  });

  it("ignores the status lines an offline reply starts with", () => {
    const offlineReply: TranscriptMessage = {
      ..._makeReply(
        `_(Understanding your question…)_\n\n_(Writing query…)_\n\n${QUESTION}`,
      ),
      metadata: { custom: { isOfflineAnswer: true } },
    };

    expect(_isCovered(offlineReply, ANSWER)).toBe(true);
  });

  it("ignores translated legacy status lines an offline reply starts with", () => {
    const offlineReply: TranscriptMessage = {
      ..._makeReply(`_(Escribiendo la consulta…)_\n\n${QUESTION}`),
      metadata: { custom: { isOfflineAnswer: true } },
    };

    expect(_isCovered(offlineReply, ANSWER)).toBe(true);
  });

  it.each([
    [
      "starts with an ordinary italic parenthetical",
      `_(Only active cases count.)_\n\n${QUESTION}`,
    ],
    [
      "has an ordinary italic parenthetical after a legacy status line",
      `_(Writing query…)_\n\n_(Only active cases count.)_\n\n${QUESTION}`,
    ],
  ])("keeps an offline reply that %s", (_label, text) => {
    const offlineReply: TranscriptMessage = {
      ..._makeReply(text),
      metadata: { custom: { isOfflineAnswer: true } },
    };

    expect(_isCovered(offlineReply, ANSWER)).toBe(false);
  });

  it("keeps a hosted reply that starts like an offline status line", () => {
    expect(
      _isCovered(_makeReply(`_(Writing query…)_\n\n${QUESTION}`), ANSWER),
    ).toBe(false);
  });

  it.each([
    [
      "has more than the question",
      _makeReply(`Two match. ${QUESTION}`),
      ANSWER,
    ],
    ["comes before an older answer", _makeReply(QUESTION), OLDER_ANSWER],
    ["comes before a different lookup", _makeReply(QUESTION), DIFFERENT_LOOKUP],
    ["is blank before a fixed error", _makeReply(""), FIX_FAILED_QUERY],
    [
      "is blank before a typed message",
      _makeReply(""),
      _makeUserMessage({ text: "And by year?" }),
    ],
  ])("keeps a reply that %s", (_label, reply, userMessage) => {
    expect(_isCovered(reply, userMessage)).toBe(false);
  });

  it("keeps a reply that holds a result", () => {
    const reply: TranscriptMessage = {
      role: "assistant",
      content: [
        { type: "text", text: "" },
        { type: "data", name: "agent-query-result", data: {} },
      ],
    };

    expect(_isCovered(reply, ANSWER)).toBe(false);
  });

  it("keeps the last reply in the thread", () => {
    expect(_isCovered(_makeReply(""))).toBe(false);
  });

  it.each([
    ["an incomplete reply before an answer", "incomplete", [ANSWER]],
    [
      "an incomplete reply before a view change and answer",
      "incomplete",
      [VIEW_CHANGE, ANSWER],
    ],
    [
      "an incomplete reply before a different lookup",
      "incomplete",
      [DIFFERENT_LOOKUP],
    ],
    ["a running reply before an answer", "running", [ANSWER]],
  ])("keeps %s", (_label, statusType, after) => {
    const reply: TranscriptMessage = {
      ..._makeReply(""),
      status: { type: statusType },
    };

    expect(_isCovered(reply, ...after)).toBe(false);
  });

  it.each([
    ["complete status", { type: "complete" }],
    ["omitted status", undefined],
  ])("covers a blank reply with %s before an answer", (_label, status) => {
    const reply: TranscriptMessage = {
      ..._makeReply(""),
      ...(status ? { status } : {}),
    };

    expect(_isCovered(reply, ANSWER)).toBe(true);
  });

  it("scans linearly across all assistant rows without copying suffixes", () => {
    const readsFor200 = _countAssistantRowReads(200);
    const readsFor400 = _countAssistantRowReads(400);

    expect(readsFor400).toBeLessThan(readsFor200 * 2.5);
    expect(readsFor400).toBeLessThanOrEqual(400 * 4);
  });

  it("stops before scanning later messages when the reply holds a non-text part", () => {
    const rawMessages: TranscriptMessage[] = [
      {
        role: "assistant",
        content: [
          { type: "text", text: "" },
          { type: "data", name: "agent-query-result", data: {} },
        ],
      },
      ...Array.from({ length: 50 }, (_unused, index) => {
        return _makeUserMessage({ text: `Follow-up ${index}` });
      }),
    ];
    const readIndices: number[] = [];
    const trackedMessages = new Proxy(rawMessages, {
      get: (target, property, receiver) => {
        if (typeof property === "string" && /^\d+$/.test(property)) {
          readIndices.push(Number(property));
        }
        return Reflect.get(target, property, receiver);
      },
    });

    expect(
      isReplyCoveredByAnswer({ messages: trackedMessages, index: 0 }),
    ).toBe(false);
    expect(readIndices).toEqual([0]);
  });
});
