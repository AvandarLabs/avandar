import { Model } from "@avandar/models";
import { OpenRouterUsage } from "@sbfn/chat/PostChatMessages/openRouter/OpenRouterUsage.ts";
import { runChatTurn } from "@sbfn/chat/PostChatMessages/runChatTurn/runChatTurn.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { APIClient } from "@/clients/APIClient";
import {
  DASHBOARD_ID,
  TEST_MESSAGES,
  makeAdapterOptions,
  runSingleHostedTurn,
  runTurnAndRetry,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/chatModelTurnExecutors/__tests__/chatModelTurnExecutors.retryContext.fixtures";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";

const sendOpenRouterRequestMock = vi.fn();
vi.mock(
  "@sbfn/chat/PostChatMessages/openRouter/sendOpenRouterRequest.ts",
  () => {
    return {
      sendOpenRouterRequest: (...args: unknown[]) => {
        return sendOpenRouterRequestMock(...args);
      },
    };
  },
);

describe("chatModelTurnExecutors hosted dashboard retryContext", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps the rename claim out of visible text and retry context when a response mixes SQL and rename calls", async () => {
    sendOpenRouterRequestMock.mockReset().mockResolvedValueOnce({
      text: "Counted and renamed dashboard",
      message: {
        tool_calls: [
          {
            function: {
              name: "generateSql",
              arguments: JSON.stringify({
                sql: "SELECT 1",
                summary: "Counted and renamed dashboard",
              }),
            },
          },
          {
            function: {
              name: "renameDashboard",
              arguments: JSON.stringify({ title: "New" }),
            },
          },
        ],
      },
      usage: OpenRouterUsage.empty,
    });
    const turn = await runChatTurn({
      messages: TEST_MESSAGES,
      context: Model.make("ChatPageContext", {
        app: "dashboards",
        dashboardId: DASHBOARD_ID,
      }),
      model: "test",
      retryContext: undefined,
      schema: {
        datasets: [],
        columns: [],
        concepts: [],
        conceptAttributes: [],
        conceptStatuses: [],
      },
      apiKey: "test",
      referer: "https://test.local",
    });
    expect(turn.attemptCount).toBe(1);
    expect(sendOpenRouterRequestMock).toHaveBeenCalledTimes(1);
    const { firstResult, retryContext } = await runTurnAndRetry({
      firstResponse: turn.result,
      submitOutcome: "applied",
    });
    expect(JSON.stringify(firstResult.content)).not.toMatch(/renamed/i);
    expect(JSON.stringify(retryContext)).not.toMatch(/rename/i);
  });

  it.each([true, false])(
    "preserves missing-anchor fallback without bridge, queuePendingEdit=%s",
    async (hasEdit) => {
      const queuePendingEdit = vi.fn();
      const queuePendingBlock = vi.fn();
      const adapterOptions = makeAdapterOptions({ submit: vi.fn() });
      adapterOptions.dashboardEditBridge = undefined;
      adapterOptions.dashboardEditorDispatch = {
        queuePendingBlock,
        ...(hasEdit ? { queuePendingEdit } : {}),
      } as never;
      adapterOptions.dashboardEditorStateRef.current = {
        activeDashboardId: DASHBOARD_ID,
        editorData: upgradeAvaPageData({
          root: { props: { title: "Dashboard" } },
          content: [
            {
              type: "HeadingBlock",
              props: {
                id: "existing",
                text: "Existing",
                level: 2,
                align: "left",
              },
            },
          ],
        }),
      } as never;
      const post = vi
        .spyOn(APIClient, "post")
        .mockResolvedValueOnce(
          Model.make("ChatResponse", {
            assistantText: "",
            dashboardBlock: {
              kind: "HeadingBlock",
              text: "New",
              position: { after: "missing" },
            },
          }) as never,
        )
        .mockResolvedValueOnce(
          Model.make("ChatResponse", { assistantText: "Retried" }) as never,
        );
      const route = { dashboardId: DASHBOARD_ID, epoch: 1 };
      const result = await runSingleHostedTurn({ adapterOptions, route });
      expect(result.content?.[0]).toMatchObject({
        text: expect.stringContaining("Could not find that position"),
      });
      await runSingleHostedTurn({ adapterOptions, route });
      const body = post.mock.calls[1]?.[0] as {
        body?: { retryContext?: unknown };
      };
      expect(body.body?.retryContext).toEqual({
        priorDashboardAction: "insert:fallback:bottom:HeadingBlock",
      });
      expect(
        hasEdit ? queuePendingEdit : queuePendingBlock,
      ).toHaveBeenCalledOnce();
    },
  );

  it("keeps valid relative placement in non-bridge retry context", async () => {
    const queuePendingEdit = vi.fn();
    const adapterOptions = makeAdapterOptions({ submit: vi.fn() });
    adapterOptions.dashboardEditBridge = undefined;
    adapterOptions.dashboardEditorDispatch = {
      queuePendingEdit,
      queuePendingBlock: vi.fn(),
    } as never;
    adapterOptions.dashboardEditorStateRef.current = {
      activeDashboardId: DASHBOARD_ID,
      editorData: upgradeAvaPageData({
        root: { props: { title: "Dashboard" } },
        content: [
          {
            type: "HeadingBlock",
            props: {
              id: "existing",
              text: "Existing",
              level: 2,
              align: "left",
            },
          },
        ],
      }),
    } as never;
    const post = vi
      .spyOn(APIClient, "post")
      .mockResolvedValueOnce(
        Model.make("ChatResponse", {
          assistantText: "",
          dashboardBlock: {
            kind: "HeadingBlock",
            text: "New",
            position: { after: "anchor-1" },
          },
        }) as never,
      )
      .mockResolvedValueOnce(
        Model.make("ChatResponse", { assistantText: "Retried" }) as never,
      );
    const route = { dashboardId: DASHBOARD_ID, epoch: 1 };
    const result = await runSingleHostedTurn({ adapterOptions, route });
    expect(result.content?.[0]).toMatchObject({
      text: expect.stringContaining("Added the block"),
    });
    await runSingleHostedTurn({ adapterOptions, route });
    const body = post.mock.calls[1]?.[0] as {
      body?: { retryContext?: unknown };
    };
    expect(body.body?.retryContext).toEqual({
      priorDashboardAction: "insert:applied:relative:HeadingBlock",
    });
    expect(queuePendingEdit).toHaveBeenCalledOnce();
  });
});
