import { Model } from "@avandar/models";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { APIClient } from "@/clients/APIClient";
import {
  DASHBOARD_ID,
  runSingleHostedTurn,
  runTurnAndRetry,
} from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/chatModelTurnExecutors/__tests__/chatModelTurnExecutors.retryContext.fixtures";
import type { CreateChatModelAdapterOptions } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/createChatModelAdapter";

describe("chatModelTurnExecutors hosted dashboard retryContext", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("sends a model-safe rename marker without leaking the bare title or display copy", async () => {
    const { firstResult, retryContext } = await runTurnAndRetry({
      firstResponse: Model.make("ChatResponse", {
        assistantText: "Renamed to SecretClinicTitle",
        dashboardRename: { title: "SecretClinicTitle" },
      }),
      submitOutcome: "applied",
    });

    expect(firstResult.content?.[0]).toMatchObject({
      type: "text",
      text: expect.stringContaining("SecretClinicTitle"),
    });
    expect(retryContext).toEqual({
      priorDashboardAction: "rename:applied",
    });
    expect(JSON.stringify(retryContext)).not.toContain("SecretClinicTitle");
  });

  it("records insert:fallback:bottom and says the block went to the bottom when placement falls back", async () => {
    const { firstResult: fallbackResult, retryContext: fallbackRetry } =
      await runTurnAndRetry({
        firstResponse: Model.make("ChatResponse", {
          assistantText: "",
          dashboardBlock: { kind: "HeadingBlock", text: "Notes" },
        }),
        submitOutcome: "fallback",
      });
    expect(fallbackResult.content?.[0]).toMatchObject({
      type: "text",
      text: expect.stringContaining("bottom of your dashboard"),
    });
    expect(fallbackRetry).toEqual({
      priorDashboardAction: "insert:fallback:bottom:HeadingBlock",
    });
  });

  it("records insert:applied:top and replaces the model's saved claim with the Save reminder for a top insert", async () => {
    const { firstResult: topResult, retryContext: topInsertRetry } =
      await runTurnAndRetry({
        firstResponse: Model.make("ChatResponse", {
          assistantText: "Added and saved!",
          dashboardBlock: {
            kind: "HeadingBlock",
            text: "Overview",
            position: "top",
          },
        }),
        submitOutcome: "applied",
      });
    expect(topResult.content?.[0]).toEqual({
      type: "text",
      text: "Added the block to your dashboard. Remember to Save your changes.",
    });
    expect(topInsertRetry).toEqual({
      priorDashboardAction: "insert:applied:top:HeadingBlock",
    });
    expect(
      (topInsertRetry as { priorDashboardBlockKind?: string } | undefined)
        ?.priorDashboardBlockKind,
    ).toBeUndefined();
  });

  it("records rename:unavailable and says the dashboard is unavailable for an unavailable rejection", async () => {
    const {
      firstResult: unavailableResult,
      retryContext: unavailableRetryContext,
    } = await runTurnAndRetry({
      firstResponse: Model.make("ChatResponse", {
        assistantText: "",
        dashboardEditRejected: { kind: "rename", reason: "unavailable" },
      }),
      submitOutcome: "applied",
    });
    expect(unavailableResult.content?.[0]).toMatchObject({
      type: "text",
      text: expect.stringContaining("no longer available"),
    });
    expect(unavailableRetryContext).toEqual({
      priorDashboardAction: "rename:unavailable",
    });
  });

  it("records insert:failed and says the block could not be added for an invalid insert rejection", async () => {
    const { firstResult: invalidResult, retryContext: rejectedInvalid } =
      await runTurnAndRetry({
        firstResponse: Model.make("ChatResponse", {
          assistantText: "",
          dashboardEditRejected: { kind: "insert", reason: "invalid" },
        }),
        submitOutcome: "applied",
      });
    expect(invalidResult.content?.[0]).toMatchObject({
      type: "text",
      text: expect.stringContaining("Could not add the block"),
    });
    expect(rejectedInvalid).toEqual({
      priorDashboardAction: "insert:failed",
    });
  });

  it("records rename:unavailable when the editor route is for another dashboard", async () => {
    const { retryContext: navigationRetryContext } = await runTurnAndRetry({
      firstResponse: Model.make("ChatResponse", {
        assistantText: "",
        dashboardRename: { title: "SecretClinicTitle" },
      }),
      submitOutcome: "stale",
      editorRoute: {
        dashboardId: "22222222-2222-4222-8222-222222222222",
        epoch: 2,
      },
    });
    expect(navigationRetryContext).toEqual({
      priorDashboardAction: "rename:unavailable",
    });
    expect(JSON.stringify(navigationRetryContext)).not.toContain(
      "SecretClinicTitle",
    );
  });

  it("records only insert:declined:DataViz when SQL assumptions are declined", async () => {
    const { retryContext: declinedRetry } = await runTurnAndRetry({
      firstResponse: Model.make("ChatResponse", {
        assistantText: "",
        dashboardBlock: {
          kind: "DataViz",
          prompt: "Filtered cases",
          sql: 'SELECT COUNT(*) FROM "d1" WHERE "email" = \'alice@example.com\'',
          vizType: "table",
        },
      }),
      submitOutcome: "applied",
    });
    expect(declinedRetry).toEqual({
      priorDashboardAction: "insert:declined:DataViz",
    });
    expect(JSON.stringify(declinedRetry)).not.toContain("alice@example.com");
  });

  it("fails a top insert without queueing it when neither a bridge nor queuePendingEdit exists", async () => {
    // Non-bridge top insert without queuePendingEdit must fail cleanly.
    const queuePendingBlock = vi.fn();
    const nonBridgeAdapter =
      createPartialDoubleForTest<CreateChatModelAdapterOptions>({
        lastTurnRef: { current: undefined },
        workspaceIdRef: { current: "ws-1" },
        copyRef: { current: {} },
        parseSqlRef: { current: vi.fn() },
        dashboardEditorStateRef: { current: {} },
        dataExplorerDispatch: {},
        dashboardEditorDispatch: { queuePendingBlock },
        chatPanelDispatch: { setPendingClarification: vi.fn() },
      });
    const postSpy = vi.spyOn(APIClient, "post").mockResolvedValueOnce(
      Model.make("ChatResponse", {
        assistantText: "Added at top!",
        dashboardBlock: {
          kind: "HeadingBlock",
          text: "Top",
          position: "top",
        },
      }) as never,
    );
    const nonBridgeResult = await runSingleHostedTurn({
      adapterOptions: nonBridgeAdapter,
      route: { dashboardId: DASHBOARD_ID, epoch: 1 },
    });
    postSpy.mockRestore();
    expect(queuePendingBlock).not.toHaveBeenCalled();
    expect(nonBridgeResult.content?.[0]).toMatchObject({
      type: "text",
      text: expect.stringContaining("Could not add the block"),
    });
  });
});
