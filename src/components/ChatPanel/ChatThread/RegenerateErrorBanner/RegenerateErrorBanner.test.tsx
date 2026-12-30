import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RegenerateErrorBanner } from "@/components/ChatPanel/ChatThread/RegenerateErrorBanner/RegenerateErrorBanner";
import { AvandarAppProvider } from "@/components/providers/AvandarAppProvider";
import { activateLocale, loadLocaleI18n } from "@/i18n/i18n";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import type { I18n } from "@lingui/core";

const explorerState = vi.hoisted(() => {
  return {
    lastQueryError: "Cannot safely analyze DuckDB SQL: uninspectable-source",
    rawSql: "select 1",
  };
});
const threadState = vi.hoisted(() => {
  return {
    isRunning: false,
    messages: [] as Array<{ role: string; content: string }>,
  };
});
const appendMock = vi.hoisted(() => {
  return vi.fn();
});
const setLastQueryErrorMock = vi.hoisted(() => {
  return vi.fn();
});

vi.mock("@assistant-ui/react", () => {
  return {
    useThread: (selector: (state: typeof threadState) => unknown) => {
      return selector(threadState);
    },
    useAui: () => {
      return {
        thread: () => {
          return { append: appendMock };
        },
      };
    },
  };
});

vi.mock("@/i18n/i18n", async (importOriginal) => {
  const original = await importOriginal<{
    loadLocaleI18n: typeof loadLocaleI18n;
  }>();
  return { ...original, loadLocaleI18n: vi.fn(original.loadLocaleI18n) };
});

vi.mock(
  "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager",
  () => {
    return {
      DataExplorerStateManager: {
        useState: () => {
          return explorerState;
        },
        useDispatch: () => {
          return { setLastQueryError: setLastQueryErrorMock };
        },
      },
    };
  },
);

describe("RegenerateErrorBanner", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    threadState.isRunning = false;
    threadState.messages = [];
    await activateLocale("en");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("explains a failed query in plain language instead of the raw error", () => {
    render(
      <AvandarAppProvider>
        <RegenerateErrorBanner />
      </AvandarAppProvider>,
    );
    expect(screen.getByText("That query failed")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Avandar couldn't confirm that this query only reads your datasets, so it didn't run it.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/uninspectable-source/)).toBeNull();
  });

  it("disables regeneration while another turn is running", () => {
    threadState.isRunning = true;
    render(
      <AvandarAppProvider>
        <RegenerateErrorBanner />
      </AvandarAppProvider>,
    );
    expect(
      screen.getByRole("button", { name: "Regenerate with the error" }),
    ).toBeDisabled();
  });

  it("disables regeneration until a restored thread's catalog loads, then sends one Spanish prompt with English chrome", async () => {
    const spanishI18n = await loadLocaleI18n("es");
    vi.mocked(loadLocaleI18n).mockClear();
    const deferred = Promise.withResolvers<I18n>();
    vi.mocked(loadLocaleI18n).mockReturnValueOnce(deferred.promise);

    threadState.messages = [
      { role: "user", content: "cuantas solicitudes hubo?" },
    ];
    render(
      <AvandarAppProvider>
        <RegenerateErrorBanner />
      </AvandarAppProvider>,
    );

    expect(screen.getByText("That query failed")).toBeInTheDocument();
    const button = screen.getByRole("button", {
      name: "Regenerate with the error",
    });
    expect(button).toBeDisabled();

    fireEvent.click(button);
    expect(appendMock).not.toHaveBeenCalled();
    expect(setLastQueryErrorMock).not.toHaveBeenCalled();

    deferred.resolve(spanishI18n);

    await waitFor(() => {
      expect(button).toBeEnabled();
    });

    fireEvent.click(button);

    expect(setLastQueryErrorMock).toHaveBeenCalledTimes(1);
    expect(setLastQueryErrorMock).toHaveBeenCalledWith(undefined);
    expect(appendMock).toHaveBeenCalledTimes(1);
    expect(appendMock).toHaveBeenCalledWith({
      role: "user",
      content: [
        {
          type: "text",
          text: "Esa consulta falló. Por favor, corrige el SQL y vuelve a intentarlo.",
        },
      ],
    });
    expect(screen.getByText("That query failed")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Regenerate with the error" }),
    ).toBeInTheDocument();
  });

  it("enables English fallback when the conversation catalog fails to load", async () => {
    const deferred = Promise.withResolvers<I18n>();
    vi.mocked(loadLocaleI18n).mockReturnValueOnce(deferred.promise);
    vi.spyOn(Logger, "error").mockImplementation(() => {
      return undefined;
    });

    threadState.messages = [
      { role: "user", content: "cuantas solicitudes hubo?" },
    ];
    render(
      <AvandarAppProvider>
        <RegenerateErrorBanner />
      </AvandarAppProvider>,
    );

    const button = screen.getByRole("button", {
      name: "Regenerate with the error",
    });
    expect(button).toBeDisabled();

    deferred.reject(new Error("offline"));

    await waitFor(() => {
      expect(button).toBeEnabled();
    });

    fireEvent.click(button);

    expect(appendMock).toHaveBeenCalledTimes(1);
    expect(appendMock).toHaveBeenCalledWith({
      role: "user",
      content: [
        {
          type: "text",
          text: "That query failed. Please fix the SQL and try again.",
        },
      ],
    });
  });

  it("keeps regeneration disabled while reloading a locale pair that previously failed, then sends one Spanish prompt", async () => {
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

    threadState.messages = [
      { role: "user", content: "cuantas solicitudes hubo?" },
    ];
    render(
      <AvandarAppProvider>
        <RegenerateErrorBanner />
      </AvandarAppProvider>,
    );

    deferred1.reject(new Error("offline"));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Regenerate with the error" }),
      ).toBeEnabled();
    });

    await act(async () => {
      await activateLocale("fr");
    });
    await act(async () => {
      await activateLocale("en");
    });

    const button = screen.getByRole("button", {
      name: "Regenerate with the error",
    });
    expect(button).toBeDisabled();

    fireEvent.click(button);
    expect(setLastQueryErrorMock).not.toHaveBeenCalled();
    expect(appendMock).not.toHaveBeenCalled();

    deferred3.resolve(spanishI18n);

    await waitFor(() => {
      expect(button).toBeEnabled();
    });

    fireEvent.click(button);

    expect(setLastQueryErrorMock).toHaveBeenCalledTimes(1);
    expect(setLastQueryErrorMock).toHaveBeenCalledWith(undefined);
    expect(appendMock).toHaveBeenCalledTimes(1);
    expect(appendMock).toHaveBeenCalledWith({
      role: "user",
      content: [
        {
          type: "text",
          text: "Esa consulta falló. Por favor, corrige el SQL y vuelve a intentarlo.",
        },
      ],
    });
  });
});
