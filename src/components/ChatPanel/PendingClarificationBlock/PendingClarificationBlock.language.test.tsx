import { useThreadRuntime } from "@assistant-ui/react";
import { Model } from "@avandar/models";
import { act, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { activateLocale, loadLocaleI18n } from "@/i18n/i18n";
import { render } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import { PendingClarificationBlock } from "./PendingClarificationBlock";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatClarifyRequestWithAudit } from "@/components/ChatPanel/chatClarify.types";
import type { I18n } from "@lingui/core";

const {
  appendMock,
  recordOutcomeMock,
  setPendingClarificationMock,
  useStateMock,
  getThreadStateMock,
  threadMessagesRef,
  clarificationCardHarness,
} = vi.hoisted(() => {
  return {
    appendMock: vi.fn(),
    recordOutcomeMock: vi.fn().mockResolvedValue(undefined),
    setPendingClarificationMock: vi.fn(),
    useStateMock: vi.fn(),
    getThreadStateMock: vi.fn(),
    threadMessagesRef: {
      current: [] as Array<{ role: string; content: string }>,
    },
    clarificationCardHarness: {
      onRequestDifferentDiscovery: undefined as (() => void) | undefined,
      isRequestDifferentDiscoveryDisabled: undefined as boolean | undefined,
    },
  };
});

vi.mock("@assistant-ui/react", () => {
  return {
    useThread: (
      selector: (state: { messages: readonly unknown[] }) => unknown,
    ) => {
      return selector({ messages: threadMessagesRef.current });
    },
    useThreadRuntime: vi.fn(),
  };
});

vi.mock("@/i18n/i18n", async (importOriginal) => {
  const original = await importOriginal<{
    loadLocaleI18n: typeof loadLocaleI18n;
  }>();
  return { ...original, loadLocaleI18n: vi.fn(original.loadLocaleI18n) };
});

vi.mock(
  "@/clients/privacy/ClarificationAuditEntryClient/ClarificationAuditEntryClient",
  () => {
    return {
      ClarificationAuditEntryClient: {
        recordOutcome: recordOutcomeMock,
      },
    };
  },
);

vi.mock(
  "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager",
  () => {
    return {
      ChatPanelStateManager: {
        useState: useStateMock,
        useDispatch: () => {
          return {
            setPendingClarification: setPendingClarificationMock,
          };
        },
      },
    };
  },
);

vi.mock("@/components/ChatPanel/ClarificationCard/ClarificationCard", () => {
  return {
    ClarificationCard: ({
      onRequestDifferentDiscovery,
      isRequestDifferentDiscoveryDisabled,
    }: {
      onRequestDifferentDiscovery?: () => void;
      isRequestDifferentDiscoveryDisabled?: boolean;
    }) => {
      clarificationCardHarness.onRequestDifferentDiscovery =
        onRequestDifferentDiscovery;
      clarificationCardHarness.isRequestDifferentDiscoveryDisabled =
        isRequestDifferentDiscoveryDisabled;
      return <div>Clarification card</div>;
    },
  };
});

vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: vi.fn(),
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: vi.fn(),
  };
});

const pendingDiscoveryClarification = {
  auditId: "clarification-audit-1",
  question: "Which option?",
  responseShape: {
    kind: "discovery",
    query: 'SELECT DISTINCT "state" FROM "mortality"',
    column: "state",
    multi: false,
    candidateValues: ["California", "CA"],
  },
  turnNumber: 1,
} satisfies ChatClarifyRequestWithAudit;

describe("PendingClarificationBlock conversation language", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    threadMessagesRef.current = [
      { role: "user", content: "cuantas solicitudes hubo?" },
    ];
    clarificationCardHarness.onRequestDifferentDiscovery = undefined;
    clarificationCardHarness.isRequestDifferentDiscoveryDisabled = undefined;
    await activateLocale("en");
    getThreadStateMock.mockReturnValue({ isRunning: false });
    useStateMock.mockReturnValue({
      pendingClarification: pendingDiscoveryClarification,
    });
    vi.mocked(useThreadRuntime).mockReturnValue(
      createPartialDoubleForTest<ReturnType<typeof useThreadRuntime>>({
        append: appendMock,
        getState: getThreadStateMock,
      }),
    );
    vi.mocked(useCurrentWorkspace).mockReturnValue(
      Model.make("Workspace", {
        id: "workspace-1" as Workspace.Id,
        ownerId: "user-1" as User.Id,
        name: "Test workspace",
        slug: "test-workspace",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        subscription: undefined,
      }),
    );
    vi.mocked(useCurrentUser).mockReturnValue(
      Model.make("User", {
        id: "user-1" as User.Id,
        aud: "authenticated",
        app_metadata: {},
        user_metadata: {},
        created_at: "2026-01-01T00:00:00.000Z",
        email: "test@example.com",
      }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("blocks discovery recovery until a restored thread's catalog loads, then appends once in Spanish", async () => {
    const spanishI18n = await loadLocaleI18n("es");
    vi.mocked(loadLocaleI18n).mockClear();
    const deferred = Promise.withResolvers<I18n>();
    vi.mocked(loadLocaleI18n).mockReturnValueOnce(deferred.promise);

    render(<PendingClarificationBlock />);

    expect(clarificationCardHarness.isRequestDifferentDiscoveryDisabled).toBe(
      true,
    );

    await act(async () => {
      await clarificationCardHarness.onRequestDifferentDiscovery?.();
    });
    expect(setPendingClarificationMock).not.toHaveBeenCalled();
    expect(appendMock).not.toHaveBeenCalled();
    expect(recordOutcomeMock).not.toHaveBeenCalled();

    deferred.resolve(spanishI18n);

    await waitFor(() => {
      expect(clarificationCardHarness.isRequestDifferentDiscoveryDisabled).toBe(
        false,
      );
    });

    await act(async () => {
      await clarificationCardHarness.onRequestDifferentDiscovery?.();
    });

    expect(setPendingClarificationMock).toHaveBeenCalledTimes(1);
    expect(setPendingClarificationMock).toHaveBeenCalledWith(undefined);
    expect(recordOutcomeMock).toHaveBeenCalledTimes(1);
    expect(recordOutcomeMock).toHaveBeenCalledWith({
      id: pendingDiscoveryClarification.auditId,
      outcome: "cancelled",
    });
    expect(appendMock).toHaveBeenCalledTimes(1);
    expect(appendMock).toHaveBeenCalledWith(
      "[La búsqueda de descubrimiento local falló. Prueba con otra columna o consulta de búsqueda sin pedirme que seleccione del catálogo que falló.]",
    );
  });

  it("enables English fallback for discovery recovery when the catalog fails to load", async () => {
    const deferred = Promise.withResolvers<I18n>();
    vi.mocked(loadLocaleI18n).mockReturnValueOnce(deferred.promise);
    vi.spyOn(Logger, "error").mockImplementation(() => {
      return undefined;
    });

    render(<PendingClarificationBlock />);

    expect(clarificationCardHarness.isRequestDifferentDiscoveryDisabled).toBe(
      true,
    );

    deferred.reject(new Error("offline"));

    await waitFor(() => {
      expect(clarificationCardHarness.isRequestDifferentDiscoveryDisabled).toBe(
        false,
      );
    });

    await act(async () => {
      await clarificationCardHarness.onRequestDifferentDiscovery?.();
    });

    expect(appendMock).toHaveBeenCalledTimes(1);
    expect(appendMock).toHaveBeenCalledWith(
      "[The local discovery lookup failed. Try a different column or lookup query without asking me to select from the failed catalog.]",
    );
  });

  it("keeps discovery recovery blocked while reloading a locale pair that previously failed, then appends once in Spanish", async () => {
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

    render(<PendingClarificationBlock />);

    deferred1.reject(new Error("offline"));

    await waitFor(() => {
      expect(clarificationCardHarness.isRequestDifferentDiscoveryDisabled).toBe(
        false,
      );
    });

    await act(async () => {
      await activateLocale("fr");
    });
    await act(async () => {
      await activateLocale("en");
    });

    expect(clarificationCardHarness.isRequestDifferentDiscoveryDisabled).toBe(
      true,
    );

    await act(async () => {
      await clarificationCardHarness.onRequestDifferentDiscovery?.();
    });
    expect(setPendingClarificationMock).not.toHaveBeenCalled();
    expect(appendMock).not.toHaveBeenCalled();
    expect(recordOutcomeMock).not.toHaveBeenCalled();

    deferred3.resolve(spanishI18n);

    await waitFor(() => {
      expect(clarificationCardHarness.isRequestDifferentDiscoveryDisabled).toBe(
        false,
      );
    });

    await act(async () => {
      await clarificationCardHarness.onRequestDifferentDiscovery?.();
    });

    expect(setPendingClarificationMock).toHaveBeenCalledTimes(1);
    expect(setPendingClarificationMock).toHaveBeenCalledWith(undefined);
    expect(recordOutcomeMock).toHaveBeenCalledTimes(1);
    expect(recordOutcomeMock).toHaveBeenCalledWith({
      id: pendingDiscoveryClarification.auditId,
      outcome: "cancelled",
    });
    expect(appendMock).toHaveBeenCalledTimes(1);
    expect(appendMock).toHaveBeenCalledWith(
      "[La búsqueda de descubrimiento local falló. Prueba con otra columna o consulta de búsqueda sin pedirme que seleccione del catálogo que falló.]",
    );
  });
});
