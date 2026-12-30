import "./chatTurnOwnership.setup";
// Loaded up front so a turn never waits on the adapter's lazy import of it.
import "@/components/ChatPanel/useAvandarChatRuntime/runOfflineDataAgentTurn/runOfflineDataAgentTurn";
import { AssistantRuntimeProvider, useLocalRuntime } from "@assistant-ui/react";
import { Model } from "@avandar/models";
import { useEffect } from "react";
import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { OfflineAnswerMessage } from "@/components/ChatPanel/OfflineAnswerMessage/OfflineAnswerMessage";
import { requestStoredSessionTitle } from "@/components/ChatPanel/useAvandarChatRuntime/requestStoredSessionTitle";
import { makeLikeFromThreadMessage } from "@/components/ChatPanel/useChatViewTranscript/threadMessageHelpers";
import { textMessage } from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import { OfflineChatEngineStore } from "@/stores/OfflineChatEngineStore/OfflineChatEngineStore";
import { act, render } from "@/test-utils";
import { deferredOwnership } from "../dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.ownership.fixtures";
import {
  makeOuterEntryHarness,
  outerEntry,
  setOuterAgentMode,
} from "./chatTurnOwnership.fixtures";
import type { ChatSessionKind } from "@/components/ChatPanel/ChatSessionIndex/ChatSessionIndex";
import type { ChatSessionActions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import type {
  AssistantRuntime,
  ChatModelAdapter,
  ThreadRuntime,
} from "@assistant-ui/react";
import type { ReactNode } from "react";
import type { Mock, MockInstance } from "vitest";

const SESSION_ID = "session-1";
const CANCELED_QUESTION = "Canceled question about Jane Doe";
const NEWEST_QUESTION = "Newest question about Jane Doe";

type OfflineChat = {
  harness: ReturnType<typeof makeOuterEntryHarness>;
  thread: ThreadRuntime;
};

type Props = {
  adapter: ChatModelAdapter;
  onRuntime: (runtime: AssistantRuntime) => void;
};

/** Hosts the runtime that records what each turn of the adapter returns. */
function OuterEntryThread({ adapter, onRuntime }: Readonly<Props>): ReactNode {
  const runtime = useLocalRuntime(adapter);
  useEffect(
    function reportRuntime() {
      onRuntime(runtime);
    },
    [onRuntime, runtime],
  );
  return (
    <AssistantRuntimeProvider runtime={runtime}>
      {null}
    </AssistantRuntimeProvider>
  );
}

/** Mounts a chat in offline mode on the dashboards page, network up. */
async function _mountOfflineChat(kind: ChatSessionKind): Promise<OfflineChat> {
  setOuterAgentMode({ enabled: false, mode: "offline" });
  const harness = makeOuterEntryHarness();
  harness.sessionKindRef.current = kind;
  harness.pageContextRef.current = Model.make("ChatPageContext", {
    app: "dashboards",
  });
  let mounted: AssistantRuntime | undefined;
  await act(async () => {
    render(
      <OuterEntryThread
        adapter={harness.adapter}
        onRuntime={(runtime) => {
          mounted = runtime;
        }}
      />,
    );
  });
  return { harness, thread: mounted!.thread };
}

/** Sends a question and waits until the thread records how its run ended. */
async function _ask(options: {
  thread: ThreadRuntime;
  question: string;
  whileRunning?: () => Promise<void>;
}): Promise<void> {
  const { thread, question, whileRunning } = options;
  await act(async () => {
    const runEnd = new Promise<void>((resolve) => {
      let wasRunning = false;
      const unsubscribe = thread.subscribe(() => {
        const { isRunning } = thread.getState();
        if (wasRunning && !isRunning) {
          unsubscribe();
          resolve();
        }
        wasRunning = isRunning;
      });
    });
    thread.append(question);
    await whileRunning?.();
    await runEnd;
  });
}

/** Stops the case-design pipeline, which still runs to its late answer. */
async function _cancelCaseDesignTurn(chat: OfflineChat): Promise<void> {
  const { thread } = chat;
  const pipeline = deferredOwnership<{ assistantText: string }>();
  outerEntry.runCase.mockReturnValueOnce(pipeline.promise);
  await _ask({
    thread,
    question: CANCELED_QUESTION,
    whileRunning: async () => {
      await vi.waitFor(() => {
        expect(outerEntry.runCase).toHaveBeenCalledTimes(1);
      });
      thread.cancelRun();
      pipeline.resolve({ assistantText: "Late answer" });
    },
  });
  expect(thread.getState().messages.at(-1)?.status?.type).toBe("complete");
}

/** Stops the data agent while its model answers, so the ask aborts. */
async function _cancelDataTurn(chat: OfflineChat): Promise<void> {
  const { harness, thread } = chat;
  harness.setModel(() => {
    thread.cancelRun();
    return textMessage("Late answer");
  });
  await _ask({ thread, question: CANCELED_QUESTION });
  // The runtime records this status only for a run that threw an AbortError.
  expect(thread.getState().messages.at(-1)?.status).toEqual({
    type: "incomplete",
    reason: "cancelled",
  });
}

/** Requests the title the way the runtime does once a run is stored. */
function _requestTitle(chat: OfflineChat): {
  completeOffline: MockInstance<typeof OfflineChatEngineStore.complete>;
  setSessionTitle: Mock<ChatSessionActions["setSessionTitle"]>;
} {
  const { harness, thread } = chat;
  const setSessionTitle = vi.fn<ChatSessionActions["setSessionTitle"]>();
  const completeOffline = vi
    .spyOn(OfflineChatEngineStore, "complete")
    .mockResolvedValue({
      text: "Case counts",
      promptTokens: 1,
      completionTokens: 1,
    });
  requestStoredSessionTitle({
    messages: thread.getState().messages.map(makeLikeFromThreadMessage),
    mask: harness.titleMaskRef.current,
    sessionId: SESSION_ID,
    workspaceId: harness.workspaceId,
    sessions: createPartialDoubleForTest<ChatSessionActions>({
      index: {
        sessions: {
          [SESSION_ID]: {
            id: SESSION_ID,
            kind: harness.sessionKindRef.current,
            titleIsPlaceholder: true,
          },
        },
      },
      setSessionTitle,
    }),
    locale: "en",
    placeholders: { data: "New chat", "case-design": "New case type" },
  });
  return { completeOffline, setSessionTitle };
}

describe.each([
  { kind: "case-design" as const, cancelTurn: _cancelCaseDesignTurn },
  { kind: "data" as const, cancelTurn: _cancelDataTurn },
])(
  "the session title after a canceled offline $kind turn",
  ({ kind, cancelTurn }) => {
    it("asks no model for a title from the canceled question", async () => {
      const chat = await _mountOfflineChat(kind);
      await cancelTurn(chat);
      const reply = chat.thread.getState().messages.at(-1);
      expect(reply?.content).toEqual([]);
      expect(OfflineAnswerMessage.isOfflineAnswer(reply?.metadata)).toBe(false);
      // The mask this turn installed would let its question through as typed.
      expect(chat.harness.titleMaskRef.current?.(CANCELED_QUESTION)).toBe(
        CANCELED_QUESTION,
      );

      const { completeOffline, setSessionTitle } = _requestTitle(chat);

      expect(outerEntry.post).not.toHaveBeenCalled();
      expect(completeOffline).not.toHaveBeenCalled();
      expect(setSessionTitle).not.toHaveBeenCalled();
    });

    it("titles the session on the device from the next kept reply", async () => {
      const chat = await _mountOfflineChat(kind);
      await cancelTurn(chat);
      chat.harness.setModel(() => {
        return textMessage("Newest answer");
      });
      await _ask({ thread: chat.thread, question: NEWEST_QUESTION });

      const { completeOffline, setSessionTitle } = _requestTitle(chat);

      await vi.waitFor(() => {
        expect(setSessionTitle).toHaveBeenCalledWith(SESSION_ID, "Case counts");
      });
      expect(completeOffline).toHaveBeenCalledTimes(1);
      const prompt = JSON.stringify(completeOffline.mock.calls[0]![0].messages);
      expect(prompt).toContain(NEWEST_QUESTION);
      expect(prompt).not.toContain(CANCELED_QUESTION);
      expect(outerEntry.post).not.toHaveBeenCalled();
    });
  },
);
