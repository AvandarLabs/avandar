// @vitest-environment happy-dom
/** Tests hosted map network error vs denial guidance and stale no-ops. */
import { Model } from "@avandar/models";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyHostedMapOrBlockedResponse } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/applyHostedMapOrBlockedResponse/applyHostedMapOrBlockedResponse";
import { makeChatReplyCopyFromI18n } from "@/components/ChatPanel/useAvandarChatRuntime/makeChatReplyCopyFromI18n";
import { i18n } from "@/i18n/i18n";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

const { readChatMapMock, canEditWorkspaceDashboardMock } = vi.hoisted(() => {
  return {
    readChatMapMock: vi.fn(),
    canEditWorkspaceDashboardMock: vi.fn(),
  };
});

vi.mock("@/clients/maps/readChatMap/readChatMap", () => {
  return { readChatMap: readChatMapMock };
});
vi.mock("@/clients/dashboards/AgentDashboards/AgentDashboards", () => {
  return {
    AgentDashboards: {
      canEditWorkspaceDashboard: canEditWorkspaceDashboardMock,
    },
  };
});

const MAP_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

function _run(options: { isStale?: () => boolean } = {}) {
  const queueBlock = vi.fn();
  const setPendingClarification = vi.fn();
  const promise = applyHostedMapOrBlockedResponse({
    turn: {
      response: Model.make("ChatResponse", {
        assistantText: "Added!",
        dashboardBlock: { kind: "Map", mapId: MAP_ID },
      }),
      currentPageContext: Model.make("ChatPageContext", {
        app: "dashboards",
        dashboardId: "dash-1",
      }),
      workspaceId: "ws-1" as Workspace.Id,
      isGenerationStale:
        options.isStale ??
        (() => {
          return false;
        }),
      copyRef: {
        current: {
          ...makeChatReplyCopyFromI18n(i18n),
          dashboardOnlyBlock: "Open a dashboard first.",
        } as ChatRuntimeCopy,
      },
      dashboardEditorStateRef: {
        current: {
          activeDashboardId: "dash-1",
        } as DashboardEditorAppState,
      },
      chatPanelDispatch: { setPendingClarification },
      queueBlock,
    },
    explorerResponse: undefined,
  });
  return { promise, queueBlock, setPendingClarification };
}

afterEach(() => {
  vi.resetAllMocks();
});

describe("applyHostedMapOrBlockedResponse network error handling", () => {
  it("returns localized retryable connection guidance on map or dashboard RPC network errors", async () => {
    readChatMapMock.mockResolvedValueOnce({ kind: "network_error" });
    canEditWorkspaceDashboardMock.mockResolvedValueOnce(true);

    const mapNet = _run();
    const mapResult = await mapNet.promise;
    const mapText =
      mapResult?.content?.[0] && "text" in mapResult.content[0]
        ? mapResult.content[0].text
        : "";

    expect(mapNet.queueBlock).not.toHaveBeenCalled();
    expect(mapNet.setPendingClarification).toHaveBeenCalledWith(undefined);
    expect(mapText).toMatch(/connection|try again/i);
    expect(mapText).not.toMatch(/no longer available/i);
    expect(mapText).not.toBe("Open a dashboard first.");

    readChatMapMock.mockResolvedValueOnce({
      kind: "ready",
      map: { id: MAP_ID, name: "Origins" },
    });
    canEditWorkspaceDashboardMock.mockRejectedValueOnce(
      new TypeError("Failed to fetch"),
    );

    const rpcNet = _run();
    const rpcResult = await rpcNet.promise;
    const rpcText =
      rpcResult?.content?.[0] && "text" in rpcResult.content[0]
        ? rpcResult.content[0].text
        : "";

    expect(rpcNet.queueBlock).not.toHaveBeenCalled();
    expect(rpcNet.setPendingClarification).toHaveBeenCalledWith(undefined);
    expect(rpcText).toMatch(/connection|try again/i);
    expect(rpcText).not.toBe("Open a dashboard first.");
  });

  it("preserves stale no-op when a network error occurs after generation changes", async () => {
    let stale = false;
    readChatMapMock.mockImplementationOnce(async () => {
      stale = true;
      return { kind: "network_error" };
    });
    canEditWorkspaceDashboardMock.mockRejectedValueOnce(
      new TypeError("Failed to fetch"),
    );

    const run = _run({
      isStale: () => {
        return stale;
      },
    });
    const result = await run.promise;

    expect(result).toEqual({ content: [] });
    expect(run.queueBlock).not.toHaveBeenCalled();
    expect(run.setPendingClarification).not.toHaveBeenCalled();
  });
});
