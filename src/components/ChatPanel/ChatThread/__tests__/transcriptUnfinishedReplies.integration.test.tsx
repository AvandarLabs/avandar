import { act, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TranscriptTestHarness as Transcript } from "@/components/ChatPanel/ChatThread/__tests__/TranscriptTestHarness";
import { makeLikesFromThreadMessages } from "@/components/ChatPanel/useChatViewTranscript/threadMessageHelpers/threadMessageHelpers";
import { render, screen } from "@/test-utils";
import type { StoredPendingClarification } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import type {
  AssistantRuntime,
  ChatModelAdapter,
  ChatModelRunResult,
  ThreadMessageLike,
} from "@assistant-ui/react";

const FAILED_REPLY =
  "Avandar could not answer this time. Try again in a moment.";
const PENDING_CLARIFICATION: StoredPendingClarification = {
  question: "Which region do you mean?",
  responseShape: {
    kind: "fixed_options",
    options: ["North", "South"],
    multi: false,
  },
  turnNumber: 1,
};

describe("unfinished replies serialized alongside a pending clarification", () => {
  it.each([
    ["legacy card without assistantMessageId", PENDING_CLARIFICATION],
    [
      "owned card with assistantMessageId",
      { ...PENDING_CLARIFICATION, assistantMessageId: "card-owner-id" },
    ],
  ])(
    "keeps a failed reply visible after reset with a %s",
    async (_label, pendingClarification) => {
      let activeRuntime: AssistantRuntime | undefined;
      const adapter: ChatModelAdapter = {
        run: async () => {
          throw new Error("secret backend error");
        },
      };
      render(
        <Transcript
          adapter={adapter}
          pendingClarification={pendingClarification}
          onRuntime={(runtime) => {
            activeRuntime = runtime;
          }}
        />,
      );

      await act(async () => {
        activeRuntime!.thread.append({
          role: "user",
          content: [{ type: "text", text: "Retry this question" }],
          startRun: false,
        });
      });

      await waitFor(() => {
        expect(activeRuntime!.thread.getState().messages).toHaveLength(1);
      });

      const parentId = activeRuntime!.thread.getState().messages[0]!.id;
      await act(async () => {
        await expect(
          Promise.resolve(activeRuntime!.thread.startRun({ parentId })),
        ).rejects.toThrow("secret backend error");
      });

      await waitFor(() => {
        expect(activeRuntime!.thread.getState().isRunning).toBe(false);
      });

      const savedLikes = makeLikesFromThreadMessages(
        activeRuntime!.thread.getState().messages,
      );
      const restored: ThreadMessageLike[] = JSON.parse(
        JSON.stringify(savedLikes),
      );
      await act(async () => {
        activeRuntime!.thread.reset(restored);
      });

      expect(await screen.findByText(FAILED_REPLY)).toBeVisible();
      expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
    },
  );

  it.each([
    ["legacy card without assistantMessageId", PENDING_CLARIFICATION],
    [
      "owned card with assistantMessageId",
      { ...PENDING_CLARIFICATION, assistantMessageId: "card-owner-id" },
    ],
  ])(
    "strips serialized status error text from a failed reply with a %s",
    async (_label, pendingClarification) => {
      let activeRuntime: AssistantRuntime | undefined;
      const adapter: ChatModelAdapter = {
        run: async () => {
          throw new Error("secret backend error");
        },
      };
      render(
        <Transcript
          adapter={adapter}
          pendingClarification={pendingClarification}
          onRuntime={(runtime) => {
            activeRuntime = runtime;
          }}
        />,
      );

      await act(async () => {
        activeRuntime!.thread.append({
          role: "user",
          content: [{ type: "text", text: "Retry this question" }],
          startRun: false,
        });
      });

      await waitFor(() => {
        expect(activeRuntime!.thread.getState().messages).toHaveLength(1);
      });

      const parentId = activeRuntime!.thread.getState().messages[0]!.id;
      await act(async () => {
        await expect(
          Promise.resolve(activeRuntime!.thread.startRun({ parentId })),
        ).rejects.toThrow("secret backend error");
      });

      await waitFor(() => {
        expect(activeRuntime!.thread.getState().isRunning).toBe(false);
      });

      const savedLikes = makeLikesFromThreadMessages(
        activeRuntime!.thread.getState().messages,
      );
      expect(JSON.stringify(savedLikes)).not.toContain("secret backend error");
    },
  );

  it("keeps a reply serialized while running visible after reset even with a pending clarification", async () => {
    const deferred = Promise.withResolvers<ChatModelRunResult>();
    let activeRuntime: AssistantRuntime | undefined;
    const adapter: ChatModelAdapter = {
      run: async () => {
        return deferred.promise;
      },
    };
    render(
      <Transcript
        adapter={adapter}
        pendingClarification={PENDING_CLARIFICATION}
        onRuntime={(runtime) => {
          activeRuntime = runtime;
        }}
      />,
    );

    await act(async () => {
      activeRuntime!.thread.append({
        role: "user",
        content: [{ type: "text", text: "Still running question" }],
      });
    });

    await waitFor(() => {
      expect(activeRuntime!.thread.getState().isRunning).toBe(true);
    });

    const savedLikes = makeLikesFromThreadMessages(
      activeRuntime!.thread.getState().messages,
    );
    const restored: ThreadMessageLike[] = JSON.parse(
      JSON.stringify(savedLikes),
    );
    await act(async () => {
      activeRuntime!.thread.cancelRun();
      deferred.resolve({ content: [{ type: "text", text: "Too late" }] });
    });
    await act(async () => {
      activeRuntime!.thread.reset(restored);
    });

    expect(await screen.findByText(FAILED_REPLY)).toBeVisible();
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
  });
});
