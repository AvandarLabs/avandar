/**
 * When somebody else signs in, `ChatPanel` empties the panel and the runtime
 * saves the chat that was open. The app is mounted as in
 * `useAvandarChatRuntime.workspaceSwitch.test.tsx`.
 */
import { act, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { ChatContextTrayStore } from "@/components/ChatPanel/ChatContextTrayStore/ChatContextTrayStore";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import {
  USER_ID,
  WORKSPACE_A,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/useAvandarChatRuntime.fixtures";
import {
  renderAppAt,
  resetHarness,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/useAvandarChatRuntime.harness";
import {
  harness,
  signInAs,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/useAvandarChatRuntime.mocks";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";

const OTHER_USER_ID = "22222222-2222-4222-8222-222222222222";
const DATASET_REF: Gadget.Ref = {
  gadgetType: "dataset",
  gadgetId: "00000000-0000-4000-8000-000000000001",
  subId: null,
};
const CLARIFICATION = {
  question: "Which year?",
  responseShape: { kind: "free_text" as const },
  turnNumber: 1 as const,
};

beforeEach(() => {
  resetHarness();
});

describe("useAvandarChatRuntime after somebody else signs in", () => {
  it("keeps the first person's tray and pending question for their return", async () => {
    await renderAppAt("/alpha/data-explorer");
    const firstChat = {
      workspaceId: WORKSPACE_A.id,
      userId: USER_ID,
      sessionId: harness.sessions!.index.selectedId,
    };
    act(() => {
      harness.chatPanelDispatch!.addToContextTray(DATASET_REF);
      harness.chatPanelDispatch!.setPendingClarification(CLARIFICATION);
    });

    act(() => {
      signInAs(OTHER_USER_ID);
    });
    await waitFor(() => {
      expect(harness.sessions).toBeDefined();
      expect(harness.sessions!.index.selectedId).not.toBe(firstChat.sessionId);
    });
    expect(harness.chatPanelState).toMatchObject({
      contextTray: [],
      pendingClarification: undefined,
    });
    expect(ChatContextTrayStore.read(firstChat)).toEqual([DATASET_REF]);
    expect(ChatThreadStore.readRecord(firstChat).pendingClarification).toEqual(
      CLARIFICATION,
    );

    act(() => {
      signInAs(USER_ID);
    });
    await waitFor(() => {
      expect(harness.chatPanelState).toMatchObject({
        contextTray: [DATASET_REF],
        pendingClarification: CLARIFICATION,
      });
    });
  });
});
