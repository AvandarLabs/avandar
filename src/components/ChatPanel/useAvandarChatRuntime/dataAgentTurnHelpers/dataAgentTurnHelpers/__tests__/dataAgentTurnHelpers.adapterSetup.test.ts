import { Model } from "@avandar/models";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { runDataAgentTurn } from "@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/runDataAgentTurn";
import {
  deferredOwnership as _deferred,
  makeOwnershipTurn as _makeTurn,
} from "./dataAgentTurnHelpers.ownership.fixtures";
import type { AgentPageContext } from "$/agent/pageContext/AgentPageContext";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AgentPageInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs";
import type { DataAgentConversation } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

const { loadDatasets, readPage, createAgentOverride } = vi.hoisted(() => {
  return {
    loadDatasets: vi.fn(),
    readPage: vi.fn(),
    createAgentOverride: vi.fn(),
  };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/explorerQueryAndDatasets",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/explorerQueryAndDatasets")
      >();
    return { ...actual, loadDataAgentDatasets: loadDatasets };
  },
);
vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs")
      >();
    return { ...actual, readAgentPageContextWithLocalDashboard: readPage };
  },
);
vi.mock(
  "@/lib/agent/dataAgent/createDataAgent/createDataAgent",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/lib/agent/dataAgent/createDataAgent/createDataAgent")
      >();
    return {
      ...actual,
      createDataAgent: (
        options: Parameters<typeof actual.createDataAgent>[0],
      ) => {
        return createAgentOverride(options) ?? actual.createDataAgent(options);
      },
    };
  },
);

beforeEach(() => {
  loadDatasets.mockReset().mockResolvedValue([]);
  readPage
    .mockReset()
    .mockResolvedValue({ pageContext: { app: "data-explorer" } });
  createAgentOverride.mockReset();
});
afterEach(() => {
  return vi.restoreAllMocks();
});

describe("dataAgentTurnHelpers adapter setup ownership", () => {
  it.each(["datasets", "page"])(
    "keeps online ask order when older %s setup finishes after a newer ask",
    async (phase) => {
      const datasets = _deferred<[]>();
      const page = _deferred<{ pageContext: AgentPageContext }>();
      const ask = vi
        .fn()
        .mockImplementation(async ({ message }: { message: string }) => {
          return {
            text: message.includes("Newest") ? "Newest answer" : "Older answer",
          };
        });
      const abort = vi.fn();
      createAgentOverride.mockReturnValue(
        createPartialDoubleForTest<DataAgentConversation["dataAgent"]>({
          ask,
          agent: { abort, state: { messages: [] } },
        }),
      );
      if (phase === "datasets") {
        loadDatasets.mockImplementationOnce(() => {
          return datasets.promise;
        });
      }
      readPage.mockImplementation(
        async ({ page: input }: { page: AgentPageInputs }) => {
          return phase === "page" && input.pathname.endsWith("older")
            ? await page.promise
            : { pageContext: { app: "data-explorer" } };
        },
      );
      const olderTurn = _makeTurn({
        workspaceId: `ws-online-entry-${phase}` as Workspace.Id,
        apiMessages: [
          Model.make("ChatClientMessage", {
            role: "user",
            content: "Older question",
          }),
        ],
      });
      const newerTurn = _makeTurn({
        ...olderTurn,
        apiMessages: [
          ...olderTurn.apiMessages,
          Model.make("ChatClientMessage", {
            role: "assistant",
            content: "Earlier answer",
          }),
          Model.make("ChatClientMessage", {
            role: "user",
            content: "Newest question",
          }),
        ],
      });
      const older = runDataAgentTurn(
        olderTurn,
        createPartialDoubleForTest<AgentPageInputs>({
          pathname: "/acme/older",
        }),
      );
      await vi.waitFor(() => {
        return expect(
          phase === "page" ? readPage : loadDatasets,
        ).toHaveBeenCalledTimes(1);
      });
      const newer = await runDataAgentTurn(
        newerTurn,
        createPartialDoubleForTest<AgentPageInputs>({
          pathname: "/acme/newer",
        }),
      );
      datasets.resolve([]);
      page.resolve({ pageContext: { app: "data-explorer" } });
      const oldResult = await older;
      expect
        .soft(newer.content)
        .toEqual([{ type: "text", text: "Newest answer" }]);
      expect.soft(oldResult.content).toEqual([]);
      expect.soft(ask).toHaveBeenCalledTimes(1);
      expect(abort).not.toHaveBeenCalled();
    },
  );

  it("starts and stops no online agent when the turn becomes stale during a page read with no successor", async () => {
    const page = _deferred<{ pageContext: AgentPageContext }>();
    const ask = vi.fn().mockResolvedValue({ text: "Stale answer" });
    const abort = vi.fn();
    createAgentOverride.mockReturnValue(
      createPartialDoubleForTest<DataAgentConversation["dataAgent"]>({
        ask,
        agent: { abort, state: { messages: [] } },
      }),
    );
    readPage.mockReturnValueOnce(page.promise);
    let stale = false;
    const pending = runDataAgentTurn(
      _makeTurn({
        workspaceId: "ws-online-stale-entry" as Workspace.Id,
        isStale: () => {
          return stale;
        },
      }),
      createPartialDoubleForTest<AgentPageInputs>({ pathname: "/acme/older" }),
    );
    await vi.waitFor(() => {
      return expect(readPage).toHaveBeenCalledTimes(1);
    });
    stale = true;
    page.resolve({ pageContext: { app: "data-explorer" } });
    expect.soft((await pending).content).toEqual([]);
    expect.soft(ask).not.toHaveBeenCalled();
    expect.soft(createAgentOverride).not.toHaveBeenCalled();
    expect(abort).not.toHaveBeenCalled();
  });
});
