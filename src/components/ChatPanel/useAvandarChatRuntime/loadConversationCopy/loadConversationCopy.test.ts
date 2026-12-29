import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { loadConversationCopy } from "@/components/ChatPanel/useAvandarChatRuntime/loadConversationCopy/loadConversationCopy";
import { makeChatReplyCopyFromI18n } from "@/components/ChatPanel/useAvandarChatRuntime/makeChatReplyCopyFromI18n";
import { activateLocale, i18n } from "@/i18n/i18n";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";

function _makeAppCopy(): ChatRuntimeCopy {
  return createPartialDoubleForTest<ChatRuntimeCopy>({
    ...makeChatReplyCopyFromI18n(i18n),
    writingQuery: "Writing query…",
    fallbackTitle: "Chat request failed",
  });
}

describe("loadConversationCopy", () => {
  beforeEach(async () => {
    await activateLocale("en");
  });

  afterEach(async () => {
    await activateLocale("en");
  });

  it("says the assistant's sentences in Spanish and keeps the app's labels in English", async () => {
    const copy = await loadConversationCopy({
      appCopy: _makeAppCopy(),
      messages: [{ role: "user", content: "cuantas solicitudes hubo?" }],
    });

    expect(copy.sqlResultsEmpty).toBe(
      "Ejecuté la consulta, pero no se encontraron datos coincidentes.",
    );
    expect(copy.mapUnavailable).toBe(
      "Ese mapa ya no está disponible en este espacio de trabajo.",
    );
    expect(copy.writingQuery).toBe("Writing query…");
    expect(copy.fallbackTitle).toBe("Chat request failed");
  });

  it("matches the reply when it is in another language than the question", async () => {
    const appCopy = _makeAppCopy();
    await expect(
      loadConversationCopy({
        appCopy,
        messages: [{ role: "user", content: "cuantas solicitudes hubo?" }],
        replyText: "Here are the requests for each week.",
      }),
    ).resolves.toBe(appCopy);
  });

  it("returns the app's copy for a conversation in the app's language", async () => {
    const appCopy = _makeAppCopy();
    await expect(
      loadConversationCopy({
        appCopy,
        messages: [{ role: "user", content: "how many requests were there?" }],
      }),
    ).resolves.toBe(appCopy);
  });
});
