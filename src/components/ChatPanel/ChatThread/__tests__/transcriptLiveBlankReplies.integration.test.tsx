/**
 * Draws live blank and data-part replies with the real chat runtime and checks
 * failure notices, pending-clarification suppression, and query result cards.
 */
import { act, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TranscriptTestHarness as Transcript } from "@/components/ChatPanel/ChatThread/__tests__/TranscriptTestHarness";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { makeLikesFromThreadMessages } from "@/components/ChatPanel/useChatViewTranscript/threadMessageHelpers/threadMessageHelpers";
import { render, screen } from "@/test-utils";
import type { StoredPendingClarification } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import type {
  AssistantRuntime,
  ChatModelAdapter,
  ChatModelRunResult,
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

function _renderLiveTranscript(options: {
  result: ChatModelRunResult;
  pendingClarification?: StoredPendingClarification;
}): { getRuntime: () => AssistantRuntime } {
  let activeRuntime: AssistantRuntime | undefined;
  const adapter: ChatModelAdapter = {
    run: async () => {
      return options.result;
    },
  };
  render(
    <Transcript
      adapter={adapter}
      pendingClarification={options.pendingClarification}
      onRuntime={(runtime) => {
        activeRuntime = runtime;
      }}
    />,
  );
  return {
    getRuntime: () => {
      if (!activeRuntime) {
        throw new Error("Expected live chat runtime to be mounted");
      }
      return activeRuntime;
    },
  };
}

afterEach(() => {
  window.localStorage.clear();
});

describe("live blank and data-part replies", () => {
  it.each([
    ["empty text", ""],
    ["whitespace-only text", " \n "],
  ])(
    "shows the failure notice for a live %s reply and keeps it after reset",
    async (_label, text) => {
      const { getRuntime } = _renderLiveTranscript({
        result: { content: [{ type: "text", text }] },
      });

      await act(async () => {
        getRuntime().thread.append({
          role: "user",
          content: [{ type: "text", text: "How many?" }],
        });
      });

      await waitFor(() => {
        expect(getRuntime().thread.getState().isRunning).toBe(false);
      });

      expect(await screen.findByText(FAILED_REPLY)).toBeVisible();
      expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();

      const savedLikes = makeLikesFromThreadMessages(
        getRuntime().thread.getState().messages,
      );
      await act(async () => {
        getRuntime().thread.reset(savedLikes);
      });

      expect(await screen.findByText(FAILED_REPLY)).toBeVisible();
      expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
    },
  );

  it("hides a live blank text reply when a clarification is pending", async () => {
    const { getRuntime } = _renderLiveTranscript({
      result: { content: [{ type: "text", text: "" }] },
      pendingClarification: PENDING_CLARIFICATION,
    });

    await act(async () => {
      getRuntime().thread.append({
        role: "user",
        content: [{ type: "text", text: "How many?" }],
      });
    });

    await waitFor(() => {
      expect(getRuntime().thread.getState().isRunning).toBe(false);
    });

    expect(await screen.findByText("How many?")).toBeVisible();
    expect(screen.queryByText(FAILED_REPLY)).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("renders a query result card when live text is empty alongside a data part", async () => {
    const queryResult = AgentQueryResult.create({
      sql: "SELECT 1 AS count",
      title: "Case count",
    });
    const { getRuntime } = _renderLiveTranscript({
      result: {
        content: [
          { type: "text", text: "" },
          AgentQueryResult.toDataPart(queryResult),
        ],
      },
    });

    await act(async () => {
      getRuntime().thread.append({
        role: "user",
        content: [{ type: "text", text: "Show the count" }],
      });
    });

    await waitFor(() => {
      expect(getRuntime().thread.getState().isRunning).toBe(false);
    });

    expect(await screen.findByRole("group")).toBeVisible();
    expect(screen.queryByText(FAILED_REPLY)).toBeNull();
  });
});
