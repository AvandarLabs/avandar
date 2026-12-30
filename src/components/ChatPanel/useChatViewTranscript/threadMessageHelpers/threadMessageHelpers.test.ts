import { describe, expect, it } from "vitest";
import {
  makeLikeFromThreadMessage,
  makeLikesFromThreadMessages,
} from "./threadMessageHelpers";

describe("makeLikeFromThreadMessage", () => {
  it("preserves incomplete assistant status while stripping status error text", () => {
    const like = makeLikeFromThreadMessage({
      id: "assistant-err",
      role: "assistant",
      content: [],
      status: {
        type: "incomplete",
        reason: "error",
        error: "secret SQL or network detail",
      },
    });

    expect(like.status).toEqual({ type: "incomplete", reason: "error" });
    expect(JSON.stringify(like)).not.toContain("secret SQL or network detail");
  });

  it("converts a running assistant message to incomplete cancelled status", () => {
    const [like] = makeLikesFromThreadMessages([
      {
        id: "assistant-run",
        role: "assistant",
        content: [],
        status: { type: "running" },
      },
    ]);

    expect(like?.status).toEqual({ type: "incomplete", reason: "cancelled" });
  });

  it("omits status for completed assistant messages and for user messages", () => {
    const completedAssistant = makeLikeFromThreadMessage({
      id: "assistant-done",
      role: "assistant",
      content: [{ type: "text", text: "Done." }],
      status: { type: "complete", reason: "stop" },
    });
    const userMessage = makeLikeFromThreadMessage({
      id: "user-1",
      role: "user",
      content: [{ type: "text", text: "Hello" }],
      status: { type: "incomplete", reason: "error", error: "ignored" },
    });

    expect(completedAssistant.status).toBeUndefined();
    expect("status" in completedAssistant).toBe(false);
    expect(userMessage.status).toBeUndefined();
    expect("status" in userMessage).toBe(false);
  });
});
