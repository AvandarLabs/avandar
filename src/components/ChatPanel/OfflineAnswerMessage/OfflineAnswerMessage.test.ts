import { describe, expect, it } from "vitest";
import { makeLikeFromThreadMessage } from "@/components/ChatPanel/useChatViewTranscript/threadMessageHelpers/threadMessageHelpers";
import { OfflineAnswerMessage } from "./OfflineAnswerMessage";

describe("OfflineAnswerMessage", () => {
  it("marks a run result and keeps its content and other metadata", () => {
    const marked = OfflineAnswerMessage.mark({
      content: [{ type: "text", text: "Two rows." }],
      metadata: { custom: { other: 1 } },
    });

    expect(marked.content).toEqual([{ type: "text", text: "Two rows." }]);
    expect(marked.metadata?.custom).toEqual({
      other: 1,
      isOfflineAnswer: true,
    });
    expect(OfflineAnswerMessage.isOfflineAnswer(marked.metadata)).toBe(true);
  });

  it("does not mark a message without the flag", () => {
    expect(OfflineAnswerMessage.isOfflineAnswer(undefined)).toBe(false);
    expect(OfflineAnswerMessage.isOfflineAnswer({ custom: {} })).toBe(false);
  });

  it.each([
    {
      text: "_(Understanding your question…)_\n\n_(Writing query…)_\n\nTwo rows.",
      expected: "Two rows.",
    },
    { text: "_(Fixing query…)_\n\n", expected: "" },
    { text: "Two rows.", expected: "Two rows." },
    {
      text: "Two rows.\n\n_(Fixing query…)_\n\n",
      expected: "Two rows.\n\n_(Fixing query…)_\n\n",
    },
    {
      text: "_(Only active cases count.)_\n\nWhich region?",
      expected: "_(Only active cases count.)_\n\nWhich region?",
    },
    {
      text: "_(Writing query…)_\n\n_(Only active cases count.)_\n\nWhich region?",
      expected: "_(Only active cases count.)_\n\nWhich region?",
    },
    {
      text: "_(Compréhension de votre question…)_\n\n_(Génération de la requête…)_\n\nWhich region?",
      expected: "Which region?",
    },
    {
      text: "_(Escribiendo la consulta…)_\n\nWhich region?",
      expected: "Which region?",
    },
    {
      text: "_(جارٍ كتابة الاستعلام…)_\n\nWhich region?",
      expected: "Which region?",
    },
    {
      text: "_(正在编写查询…)_\n\nWhich region?",
      expected: "Which region?",
    },
  ])("reads $text without the status lines it starts with", (example) => {
    expect(OfflineAnswerMessage.getTextWithoutStatusLines(example.text)).toBe(
      example.expected,
    );
  });

  it("keeps the mark when the thread is stored", () => {
    const stored = makeLikeFromThreadMessage({
      id: "m1",
      role: "assistant",
      content: [{ type: "text", text: "Two rows." }],
      metadata: OfflineAnswerMessage.mark({}).metadata,
    });

    expect(
      OfflineAnswerMessage.isOfflineAnswer(
        JSON.parse(JSON.stringify(stored)).metadata,
      ),
    ).toBe(true);
  });
});
