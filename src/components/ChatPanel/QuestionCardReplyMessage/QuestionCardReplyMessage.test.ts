/** Unit tests for marking and identifying blank question-card replies. */
import { describe, expect, it } from "vitest";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { makeLikeFromThreadMessage } from "@/components/ChatPanel/useChatViewTranscript/threadMessageHelpers";
import { QuestionCardReplyMessage } from "./QuestionCardReplyMessage";
import type { ChatModelRunResult } from "@assistant-ui/react";

describe("QuestionCardReplyMessage", () => {
  describe("markIfBlank", () => {
    it.each([
      ["an omitted content array", {}],
      ["an empty content array", { content: [] }],
      ["empty text", { content: [{ type: "text" as const, text: "" }] }],
      [
        "whitespace-only text",
        { content: [{ type: "text" as const, text: " \n\t " }] },
      ],
    ] as ReadonlyArray<readonly [string, ChatModelRunResult]>)(
      "marks %s with askedOnCard: true",
      (_label, result) => {
        const marked = QuestionCardReplyMessage.markIfBlank(result);

        expect(QuestionCardReplyMessage.isAskedOnCard(marked.metadata)).toBe(
          true,
        );
      },
    );

    it("preserves existing custom metadata flags when marking a blank reply", () => {
      const result: ChatModelRunResult = {
        content: [{ type: "text", text: "" }],
        metadata: {
          custom: {
            isOfflineAnswer: true,
            hostedText: "<value 1>",
            hostedUserMessage: { status: "approved", text: "safe text" },
            isDiscoveryContinuation: true,
          },
        },
      };

      const marked = QuestionCardReplyMessage.markIfBlank(result);

      expect(marked.metadata?.custom).toEqual({
        isOfflineAnswer: true,
        hostedText: "<value 1>",
        hostedUserMessage: { status: "approved", text: "safe text" },
        isDiscoveryContinuation: true,
        askedOnCard: true,
      });
    });

    it("leaves a reply with non-blank text unmarked", () => {
      const result: ChatModelRunResult = {
        content: [{ type: "text", text: "Which region?" }],
      };

      const marked = QuestionCardReplyMessage.markIfBlank(result);

      expect(marked).toBe(result);
      expect(QuestionCardReplyMessage.isAskedOnCard(marked.metadata)).toBe(
        false,
      );
    });

    it.each([
      ["a query result data part", AgentQueryResult.PART_NAME],
      ["a dashboard block data part", AgentDashboardBlock.PART_NAME],
    ])(
      "leaves blank text paired with %s unmarked",
      (_label, dataPartName) => {
        const result: ChatModelRunResult = {
          content: [
            { type: "text", text: "" },
            { type: "data", name: dataPartName, data: {} },
          ],
        };

        const marked = QuestionCardReplyMessage.markIfBlank(result);

        expect(marked).toBe(result);
        expect(QuestionCardReplyMessage.isAskedOnCard(marked.metadata)).toBe(
          false,
        );
      },
    );

    it.each([
      [
        "an incomplete error status",
        { type: "incomplete" as const, reason: "error" as const },
      ],
      [
        "an incomplete cancelled status",
        { type: "incomplete" as const, reason: "cancelled" as const },
      ],
      ["a running status", { type: "running" as const }],
    ])("leaves a blank reply with %s unmarked", (_label, status) => {
      const result: ChatModelRunResult = {
        content: [{ type: "text", text: "" }],
        status,
      };

      const marked = QuestionCardReplyMessage.markIfBlank(result);

      expect(marked).toBe(result);
      expect(QuestionCardReplyMessage.isAskedOnCard(marked.metadata)).toBe(
        false,
      );
    });
  });

  describe("isAskedOnCard", () => {
    it("returns true only when metadata.custom.askedOnCard is strictly true", () => {
      expect(
        QuestionCardReplyMessage.isAskedOnCard({
          custom: { askedOnCard: true },
        }),
      ).toBe(true);
    });

    it.each([
      ["undefined metadata", undefined],
      ["empty metadata", {}],
      ["empty custom metadata", { custom: {} }],
      ["askedOnCard: false", { custom: { askedOnCard: false } }],
      ["askedOnCard as a string", { custom: { askedOnCard: "true" } }],
    ])("returns false for %s", (_label, metadata) => {
      expect(QuestionCardReplyMessage.isAskedOnCard(metadata)).toBe(false);
    });
  });

  it("survives makeLikeFromThreadMessage and JSON serialization", () => {
    const marked = QuestionCardReplyMessage.markIfBlank({
      content: [{ type: "text", text: "" }],
      metadata: { custom: { isOfflineAnswer: true } },
    });
    const like = makeLikeFromThreadMessage({
      id: "assistant-1",
      role: "assistant",
      content: marked.content ?? [],
      status: { type: "complete", reason: "stop" },
      metadata: marked.metadata,
    });
    const stored = JSON.parse(JSON.stringify(like)) as typeof like;

    expect(QuestionCardReplyMessage.isAskedOnCard(stored.metadata)).toBe(true);
    expect(stored.metadata?.custom?.isOfflineAnswer).toBe(true);
  });
});
