import { ReplyLanguageRules } from "@sbfn/chat/PostChatMessages/prompt/ReplyLanguageRules/ReplyLanguageRules.ts";
import { describe, expect, it } from "vitest";

describe("ReplyLanguageRules", () => {
  it("ties the chat's language to what the user typed, not to app lines", () => {
    expect(ReplyLanguageRules.chat).toContain(
      "the language of the last message the user typed",
    );
    expect(ReplyLanguageRules.chat).toContain("[View changed: ...]");
    expect(ReplyLanguageRules.chat).toContain("`candidateValues`");
  });
});
