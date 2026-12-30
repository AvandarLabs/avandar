import { I18nProvider } from "@lingui/react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useConversationI18n } from "@/components/ChatPanel/conversationLanguage/useConversationI18n";
import { activateLocale, i18n, loadLocaleI18n } from "@/i18n/i18n";
import { Logger } from "@/utils/Logger";
import type { I18n } from "@lingui/core";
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

vi.mock("@/i18n/i18n", async (importOriginal) => {
  const original = await importOriginal<{
    loadLocaleI18n: typeof loadLocaleI18n;
  }>();
  return { ...original, loadLocaleI18n: vi.fn(original.loadLocaleI18n) };
});

function _wrapper({ children }: { children: ReactNode }): ReactNode {
  return createElement(I18nProvider, { i18n }, children);
}

describe("useConversationI18n", () => {
  beforeEach(async () => {
    vi.mocked(loadLocaleI18n).mockClear();
    threadMessagesRef.current = [
      {
        role: "user",
        content: [{ type: "text", text: "How many cases are open?" }],
      },
    ];
    await activateLocale("en");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("is not pending when the thread matches the app language", () => {
    const { result } = renderHook(useConversationI18n, { wrapper: _wrapper });

    expect(result.current.isPending).toBe(false);
    expect(result.current.i18n.locale).toBe("en");
    expect(loadLocaleI18n).not.toHaveBeenCalled();
  });

  it("reloads a separate conversation catalog when the app locale changes mid-session", async () => {
    const englishI18n = await loadLocaleI18n("en");
    vi.mocked(loadLocaleI18n).mockClear();
    const deferred = Promise.withResolvers<I18n>();
    vi.mocked(loadLocaleI18n).mockReturnValueOnce(deferred.promise);

    const { result } = renderHook(useConversationI18n, { wrapper: _wrapper });

    expect(result.current.i18n.locale).toBe("en");
    expect(result.current.isPending).toBe(false);

    await act(async () => {
      await activateLocale("es");
    });

    expect(i18n.locale).toBe("es");
    expect(result.current.isPending).toBe(true);

    deferred.resolve(englishI18n);

    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
      expect(result.current.i18n.locale).toBe("en");
      expect(result.current.i18n).not.toBe(i18n);
    });
  });

  it("stays pending until a deferred thread catalog resolves and clears pending after resolution", async () => {
    const spanishI18n = await loadLocaleI18n("es");
    vi.mocked(loadLocaleI18n).mockClear();
    const deferred = Promise.withResolvers<I18n>();
    vi.mocked(loadLocaleI18n).mockReturnValueOnce(deferred.promise);

    threadMessagesRef.current = [
      {
        role: "user",
        content: [{ type: "text", text: "cuantas solicitudes hubo?" }],
      },
    ];

    const { result } = renderHook(useConversationI18n, { wrapper: _wrapper });

    expect(result.current.isPending).toBe(true);
    expect(result.current.i18n.locale).toBe("en");

    deferred.resolve(spanishI18n);

    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
      expect(result.current.i18n.locale).toBe("es");
    });
  });

  it("becomes pending immediately when the thread switches to another language", async () => {
    const spanishI18n = await loadLocaleI18n("es");
    const frenchI18n = await loadLocaleI18n("fr");
    vi.mocked(loadLocaleI18n).mockClear();
    vi.mocked(loadLocaleI18n).mockResolvedValueOnce(spanishI18n);

    threadMessagesRef.current = [
      {
        role: "user",
        content: [{ type: "text", text: "cuantas solicitudes hubo?" }],
      },
    ];

    const { result, rerender } = renderHook(useConversationI18n, {
      wrapper: _wrapper,
    });

    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
      expect(result.current.i18n.locale).toBe("es");
    });

    const deferredFrench = Promise.withResolvers<I18n>();
    vi.mocked(loadLocaleI18n).mockReturnValueOnce(deferredFrench.promise);
    threadMessagesRef.current = [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "combien de demandes avons-nous reçues chaque semaine ?",
          },
        ],
      },
    ];

    rerender();
    expect(result.current.isPending).toBe(true);

    deferredFrench.resolve(frenchI18n);

    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
      expect(result.current.i18n.locale).toBe("fr");
    });
  });

  it("resolves to the app fallback and clears pending when the catalog import rejects", async () => {
    const deferred = Promise.withResolvers<I18n>();
    vi.mocked(loadLocaleI18n).mockReturnValueOnce(deferred.promise);
    vi.spyOn(Logger, "error").mockImplementation(() => {
      return undefined;
    });

    threadMessagesRef.current = [
      {
        role: "user",
        content: [{ type: "text", text: "cuantas solicitudes hubo?" }],
      },
    ];

    const { result } = renderHook(useConversationI18n, { wrapper: _wrapper });

    expect(result.current.isPending).toBe(true);

    deferred.reject(new Error("offline"));

    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
      expect(result.current.i18n).toBe(i18n);
    });
  });

  it("stays pending when returning to a locale pair after an earlier failed load", async () => {
    const spanishI18n = await loadLocaleI18n("es");
    vi.mocked(loadLocaleI18n).mockClear();
    vi.spyOn(Logger, "error").mockImplementation(() => {
      return undefined;
    });
    const deferred1 = Promise.withResolvers<I18n>();
    const deferred2 = Promise.withResolvers<I18n>();
    const deferred3 = Promise.withResolvers<I18n>();
    vi.mocked(loadLocaleI18n)
      .mockReturnValueOnce(deferred1.promise)
      .mockReturnValueOnce(deferred2.promise)
      .mockReturnValueOnce(deferred3.promise);

    threadMessagesRef.current = [
      {
        role: "user",
        content: [{ type: "text", text: "cuantas solicitudes hubo?" }],
      },
    ];

    const { result } = renderHook(useConversationI18n, { wrapper: _wrapper });

    expect(result.current.isPending).toBe(true);
    expect(result.current.i18n.locale).toBe("en");
    expect(loadLocaleI18n).toHaveBeenCalledTimes(1);

    deferred1.reject(new Error("offline"));

    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
      expect(result.current.i18n.locale).toBe("en");
    });

    await act(async () => {
      await activateLocale("fr");
    });

    expect(result.current.isPending).toBe(true);
    expect(result.current.i18n.locale).toBe("fr");
    expect(loadLocaleI18n).toHaveBeenCalledTimes(2);

    await act(async () => {
      await activateLocale("en");
    });

    expect(result.current.isPending).toBe(true);
    expect(result.current.i18n.locale).toBe("en");
    expect(loadLocaleI18n).toHaveBeenCalledTimes(3);

    deferred3.resolve(spanishI18n);

    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
      expect(result.current.i18n.locale).toBe("es");
    });
  });

  it("stays pending when switching back to a Spanish thread after an earlier failure and falls back if the retry also rejects", async () => {
    vi.spyOn(Logger, "error").mockImplementation(() => {
      return undefined;
    });
    const deferred1 = Promise.withResolvers<I18n>();
    const deferred2 = Promise.withResolvers<I18n>();
    vi.mocked(loadLocaleI18n)
      .mockReturnValueOnce(deferred1.promise)
      .mockReturnValueOnce(deferred2.promise);

    threadMessagesRef.current = [
      {
        role: "user",
        content: [{ type: "text", text: "cuantas solicitudes hubo?" }],
      },
    ];

    const { result, rerender } = renderHook(useConversationI18n, {
      wrapper: _wrapper,
    });

    deferred1.reject(new Error("offline"));

    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
      expect(result.current.i18n).toBe(i18n);
    });

    threadMessagesRef.current = [
      {
        role: "user",
        content: [{ type: "text", text: "How many cases are open?" }],
      },
    ];
    rerender();
    expect(result.current.isPending).toBe(false);

    threadMessagesRef.current = [
      {
        role: "user",
        content: [{ type: "text", text: "cuantas solicitudes hubo?" }],
      },
    ];
    rerender();
    expect(result.current.isPending).toBe(true);

    deferred2.reject(new Error("still offline"));

    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
      expect(result.current.i18n).toBe(i18n);
    });
  });
});
