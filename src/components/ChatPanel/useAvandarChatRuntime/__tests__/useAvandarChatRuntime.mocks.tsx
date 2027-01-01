/**
 * Module mocks for the `useAvandarChatRuntime` session tests, which mount the
 * chat runtime as it runs in the app: inside the real workspace route
 * component and `WorkspaceLayout` provider tree, with a Data Explorer that
 * runs the SQL the chat applies. Import this module first so the mocks are
 * registered before anything they replace is loaded.
 *
 * What is real: the `/$workspaceSlug` route component and `remountDeps`,
 * `RootLayout`, `WorkspaceLayout`, `WorkspaceLayoutContents` and every state
 * manager it provides, `useAvandarChatRuntime` with its model adapter and
 * `ChatThreadStore`, `ChatViewTranscriptSync`, and `useDataQuery`. Queries run
 * through the app's own `AvaQueryClient`, so its retry and cache policy apply
 * as they do in the app.
 *
 * What is faked: the network (`APIClient.post` for the chat turn,
 * `runStructuredQueryWithMetadata` for query execution), identity hooks, and
 * leaf UI that needs a live backend. `AppShell` is replaced by a shell that
 * mounts the real `ChatPanel` outside the routed content, so the runtime waits
 * for the chats as it does in the app. Only the panel's header and thread UI
 * are replaced.
 */
import { vi } from "vitest";
import type { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import type { ChatSessionActions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import type { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { useLocalRuntime } from "@assistant-ui/react";

type ChatRuntime = ReturnType<typeof useLocalRuntime>;
type ExplorerState = ReturnType<typeof DataExplorerStateManager.useState>;
type ExplorerDispatch = ReturnType<typeof DataExplorerStateManager.useDispatch>;
type ChatPanelState = ReturnType<typeof ChatPanelStateManager.useState>;
type ChatPanelDispatch = ReturnType<typeof ChatPanelStateManager.useDispatch>;

type HoistedHarness = {
  runtime?: ChatRuntime;
  startNewChat?: () => void;
  explorerState?: ExplorerState;
  explorerDispatch?: ExplorerDispatch;
  queryStatus?: "pending" | "success" | "error";
  chatPanelState?: ChatPanelState;
  chatPanelDispatch?: ChatPanelDispatch;
  sessions?: ChatSessionActions;
  /** Whether the thread shows the real card of a proposed case type. */
  isDraftCardShown?: boolean;
};

type SignedInAccount = {
  /** Unset for the member that the fixtures name. */
  userId?: string;
  listeners: Set<() => void>;
};

// Live handles the mocked shell and the explorer stand-in publish for the
// test body, plus the network fakes each test programs.
const {
  hoistedHarness,
  hoistedApiPostMock,
  hoistedRunQueryMock,
  hoistedReadChatMapMock,
  hoistedAccount,
} = vi.hoisted(() => {
  const harnessState: HoistedHarness = {};
  const account: SignedInAccount = { listeners: new Set() };
  return {
    hoistedHarness: harnessState,
    hoistedApiPostMock: vi.fn(),
    hoistedRunQueryMock: vi.fn(),
    hoistedReadChatMapMock: vi.fn(),
    hoistedAccount: account,
  };
});

/**
 * What the mounted app exposes to the test: the chat runtime and its New chat
 * action, the explorer's state and dispatch, the status of the explorer's
 * current query, and the chat panel's state and dispatch.
 */
export const harness = hoistedHarness;

/** Stands in for `APIClient.post`, which carries the chat turn. */
export const apiPostMock = hoistedApiPostMock;

/** Stands in for `runStructuredQueryWithMetadata`, which runs explorer SQL. */
export const runQueryMock = hoistedRunQueryMock;

/** Stands in for `readChatMap`, which verifies map access before placement. */
export const readChatMapMock = hoistedReadChatMapMock;

/**
 * Changes who is signed in while the app stays mounted. Without a user ID,
 * the member that the fixtures name is signed in again.
 */
export function signInAs(userId?: string): void {
  hoistedAccount.userId = userId;
  hoistedAccount.listeners.forEach((listener) => {
    listener();
  });
}

vi.mock("@/hooks/workspaces/useCurrentWorkspace", async () => {
  const { useParams } = await import("@tanstack/react-router");
  const { WORKSPACE_A, WORKSPACE_B } =
    await import("@/components/ChatPanel/useAvandarChatRuntime/__tests__/useAvandarChatRuntime.fixtures");
  return {
    useCurrentWorkspace: () => {
      const { workspaceSlug } = useParams({ strict: false }) as {
        workspaceSlug?: string;
      };
      return workspaceSlug === WORKSPACE_B.slug ? WORKSPACE_B : WORKSPACE_A;
    },
  };
});

vi.mock("@/hooks/users/useCurrentUser", async () => {
  const { useSyncExternalStore } = await import("react");
  const { USER_ID } =
    await import("@/components/ChatPanel/useAvandarChatRuntime/__tests__/useAvandarChatRuntime.fixtures");
  const subscribe = (listener: () => void) => {
    hoistedAccount.listeners.add(listener);
    return () => {
      hoistedAccount.listeners.delete(listener);
    };
  };
  return {
    useCurrentUser: () => {
      const userId = useSyncExternalStore(subscribe, () => {
        return hoistedAccount.userId ?? USER_ID;
      });
      return { id: userId };
    },
  };
});

vi.mock("@/clients/WorkspaceClient", () => {
  return { WorkspaceClient: {} };
});

vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: hoistedApiPostMock } };
});

vi.mock("@/clients/maps/readChatMap/readChatMap", () => {
  return { readChatMap: hoistedReadChatMapMock };
});

vi.mock(
  "@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata",
  () => {
    return { runStructuredQueryWithMetadata: hoistedRunQueryMock };
  },
);

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock("@/components/privacy/privacy-helpers/PendingAcks", () => {
  return {
    PendingAcks: {
      prepareAckForText: async () => {
        return () => {
          return undefined;
        };
      },
      clearAll: vi.fn(),
    },
  };
});

vi.mock("@/views/DataExplorerApp/QueryForm/useSqlToStructuredQuery", () => {
  return {
    useSqlToStructuredQuery: () => {
      return {
        isReady: true,
        parseSql: () => {
          throw new Error("structured mapping is not under test");
        },
      };
    },
  };
});

vi.mock("@/i18n/useLanguagePreference", () => {
  return {
    useWorkspaceLanguage: () => {
      return { locale: "en" };
    },
  };
});

vi.mock("@/i18n/WorkspaceI18nProvider", async () => {
  const { I18nProvider } = await import("@lingui/react");
  const { i18n } = await import("@lingui/core");
  return {
    WorkspaceI18nProvider: ({ children }: { children: React.ReactNode }) => {
      return <I18nProvider i18n={i18n}>{children}</I18nProvider>;
    },
  };
});

vi.mock("@/hooks/permissions/useHasPermission/useHasPermission", () => {
  return {
    useHasPermission: () => {
      return true;
    },
  };
});

vi.mock("@/hooks/permissions/useIsGlobalAdmin/useIsGlobalAdmin", () => {
  return {
    useIsGlobalAdmin: () => {
      return false;
    },
  };
});

vi.mock("@/clients/ontology/ConceptClient", () => {
  return {
    ConceptClient: {
      useGetAll: () => {
        return [[], false, {}];
      },
    },
  };
});

vi.mock(
  "@/components/layouts/RootLayout/useSpotlightActions/useSpotlightActions",
  () => {
    return {
      useSpotlightActions: () => {
        return [];
      },
    };
  },
);

vi.mock(
  "@/components/layouts/RootLayout/useRootWorkspaceChecks/useRootWorkspaceChecks",
  () => {
    return { useRootWorkspaceChecks: vi.fn() };
  },
);

vi.mock("@/components/AppDropzone/AppDropzone", () => {
  return {
    AppDropzone: ({ children }: { children: React.ReactNode }) => {
      return <>{children}</>;
    },
  };
});

vi.mock("@/components/Nux/NuxRoot/NuxRoot", () => {
  return {
    NuxRoot: () => {
      return null;
    },
  };
});

vi.mock("@/components/ChatPanel/ChatPanelHeader/ChatPanelHeader", () => {
  return {
    ChatPanelHeader: () => {
      return null;
    },
  };
});

vi.mock(
  "@/components/Nux/NuxTour/useNuxOpenChatPanel/NuxOpenChatPanelEffect",
  () => {
    return {
      NuxOpenChatPanelEffect: () => {
        return null;
      },
    };
  },
);

// `ChatPanel` renders the thread inside the runtime's provider, so this is
// where the runtime can be read.
vi.mock("@/components/ChatPanel/ChatThread/ChatThread", async () => {
  const { useAssistantRuntime } = await import("@assistant-ui/react");
  const { CaseTypeDraftBlock } =
    await import("@/components/ChatPanel/CaseTypeDraftBlock/CaseTypeDraftBlock");
  return {
    ChatThread: () => {
      hoistedHarness.runtime = useAssistantRuntime();
      return hoistedHarness.isDraftCardShown ? <CaseTypeDraftBlock /> : null;
    },
  };
});

// Mounts `ChatPanel` where `AppShell` does: beside the routed content, for as
// long as the shell is mounted.
vi.mock("@/components/AppShell/AppShell", async () => {
  const { ChatPanel } =
    await import("@/components/ChatPanel/ChatPanel/ChatPanel");
  const { ChatPanelStateManager } =
    await import("@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager");
  const { useChatSessions } =
    await import("@/components/ChatPanel/ChatSessionProvider/useChatSessions");
  const { NewCaseTypeButton } =
    await import("@/views/OntologyDesignerApp/NewCaseTypeButton");

  function ChatHarnessBridge(): null {
    const sessions = useChatSessions();
    hoistedHarness.startNewChat = () => {
      sessions?.startDataSession();
    };
    hoistedHarness.chatPanelState = ChatPanelStateManager.useState();
    hoistedHarness.chatPanelDispatch = ChatPanelStateManager.useDispatch();
    hoistedHarness.sessions = sessions;
    return null;
  }

  return {
    AppShell: ({ children }: { children: React.ReactNode }) => {
      return (
        <>
          {children}
          <ChatHarnessBridge />
          <NewCaseTypeButton />
          <ChatPanel />
        </>
      );
    },
  };
});
