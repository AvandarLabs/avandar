import { I18nProvider } from "@lingui/react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useConversationI18n } from "@/components/ChatPanel/conversationLanguage/useConversationI18n/useConversationI18n";
import { activateLocale, i18n } from "@/i18n/i18n";
import type { ReactNode } from "react";

const { threadMessagesRef } = vi.hoisted(() => {
  return {
    threadMessagesRef: {
      current: [
        {
          role: "user",
          content: [{ type: "text", text: "How many cases are open?" }],
        },
      ],
    },
  };
});

vi.mock("@assistant-ui/react", () => {
  return {
    useThread: (selector: (state: { messages: unknown[] }) => unknown) => {
      return selector({ messages: threadMessagesRef.current });
    },
  };
});

describe("useConversationI18n", () => {
  beforeEach(async () => {
    await activateLocale("en");
  });

  it("reloads a separate conversation catalog when the app locale changes mid-session", async () => {
    const { result } = renderHook(useConversationI18n, {
      wrapper: ({ children }: { children: ReactNode }) => {
        return createElement(I18nProvider, { i18n }, children);
      },
    });

    await waitFor(() => {
      expect(result.current.locale).toBe("en");
    });

    await act(async () => {
      await activateLocale("es");
    });

    await waitFor(() => {
      expect(i18n.locale).toBe("es");
      expect(result.current.locale).toBe("en");
      expect(result.current).not.toBe(i18n);
    });
  });
});
