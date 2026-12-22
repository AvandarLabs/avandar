// @vitest-environment happy-dom
import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { camelCaseKeysDeep } from "@avandar/utils";
import { formatDashboardCardLine } from "$/agent/dashboardBlocks/dashboardCardLine";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { buildDashboardCardInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/attachDashboardInventory";
import { createTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.fixtures";
import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import * as UpdateRowModule from "@/clients/dashboards/updateDashboardRowIfUnchanged";
import { UserClient } from "@/clients/UserClient";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { AgentDashboardStatusMessage } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardStatusMessage";
import { confirmAgentDashboardCard } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard";
import {
  BridgeObserver,
  RealEditorChild,
  type BridgeHarnessHandles,
} from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/realBridgeTestHarness";
import { addAgentDashboardBlock } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/addAgentDashboardBlock";
import { applyHostedDashboardEdit } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/applyHostedDashboardEdit";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { render } from "@/test-utils";
import { DashboardColumnBindingPreparation } from "@/views/DashboardApp/AvaPage/utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import { DashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridge";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

const WORKSPACE_ID = "11111111-1111-4111-8111-111111111111" as Workspace.Id;
const DASHBOARD_ID = "22222222-2222-4222-8222-222222222222" as Dashboard.Id;
const EDIT_PATH = `/w/dashboards/edit/${DASHBOARD_ID}`;
const IDENTITY = { workspaceId: WORKSPACE_ID, userId: "u-1", sessionId: "s-1" };

function _makeTestPageData(options: {
  title: string;
  ids: readonly string[];
}): AvaPageData {
  return upgradeAvaPageData({
    root: { props: { title: options.title } },
    content: options.ids.map((id) => {
      return {
        type: "HeadingBlock" as const,
        props: { id, text: id, level: 2 as const, align: "left" as const },
      };
    }),
  });
}

function _expectAnalyticsBlockCount(options: {
  calls: number;
  blockCountAfter: number;
}): void {
  expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(options.calls);
  expect(AnalyticsClient.logEvent).toHaveBeenLastCalledWith(
    expect.objectContaining({
      payload: expect.objectContaining({
        blockCountAfter: options.blockCountAfter,
      }),
    }),
  );
}

function _buildHostedCall(options: {
  handles: BridgeHarnessHandles;
  editorRoute: { dashboardId?: string; epoch: number };
}) {
  return {
    response: {
      __type: "ChatResponse" as const,
      assistantText: "",
      dashboardBlock: { kind: "HeadingBlock" as const, text: "Hosted block" },
    },
    currentPageContext: {
      __type: "ChatPageContext" as const,
      app: "dashboards" as const,
      dashboardId: DASHBOARD_ID,
    },
    workspaceId: WORKSPACE_ID,
    turnId: "hosted-turn-1",
    editorRoute: options.editorRoute,
    isGenerationStale: () => {
      return false;
    },
    approveSql: async () => {
      return true;
    },
    dashboardEditorStateRef: options.handles.stateRef,
    dashboardEditorDispatch: options.handles.dispatch,
    dashboardEditBridge: options.handles.bridge,
  };
}

describe("confirmAgentDashboardCard, saveDashboardEdit, and real bridge idempotency", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.spyOn(UserClient, "canAccessResource").mockResolvedValue(true);
    vi.spyOn(AnalyticsClient, "logEvent").mockResolvedValue(undefined);
    vi.spyOn(
      DashboardColumnBindingPreparation,
      "prepareDocument",
    ).mockImplementation(async ({ data }) => {
      return data;
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rereads a committed DataViz after lost response via real saveDashboardEdit, keeps one item with matching id/scopeKey, refreshes caches, and avoids duplicate analytics", async () => {
    let storedRow: Dashboard.T = {
      id: DASHBOARD_ID,
      workspaceId: WORKSPACE_ID,
      name: "Sales",
      config: _makeTestPageData({ title: "Sales", ids: ["existing-1"] }) as Dashboard.T["config"],
      updatedAt: "2026-12-21T00:00:00.000Z",
    } as Dashboard.T;
    let updateCalls = 0;

    vi.spyOn(DashboardClient, "getById").mockImplementation(async () => {
      return structuredClone(storedRow);
    });
    vi.spyOn(
      UpdateRowModule,
      "updateDashboardRowIfUnchanged",
    ).mockImplementation(async ({ dbUpdate }) => {
      updateCalls += 1;
      storedRow = {
        ...storedRow,
        ...(dbUpdate.name ? { name: dbUpdate.name } : {}),
        ...(dbUpdate.config
          ? {
              config: camelCaseKeysDeep(
                dbUpdate.config as Record<string, unknown>,
              ) as Dashboard.T["config"],
            }
          : {}),
        updatedAt: "2026-12-21T00:01:00.000Z",
      };
      throw new Error("Simulated lost HTTP response after commit");
    });
    const invalidateSpy = vi
      .spyOn(AvaQueryClient, "invalidateQueries")
      .mockResolvedValue(undefined);

    const block = {
      kind: "DataViz" as const,
      vizType: "bar" as const,
      sql: "SELECT 1",
      prompt: "Count rows",
    };
    const dataVizCard = AgentDashboardBlock.createEdit({
      proposal: {
        kind: "insert",
        block,
        placement: { edge: "bottom", fallback: false },
      },
      candidates: [{ id: DASHBOARD_ID, name: "Sales" }],
    });
    const closedEditor = {
      activeDashboardId: undefined,
      editorData: undefined,
      dispatch: { queuePendingBlock: vi.fn() },
    };
    const confirmOpts = {
      card: dataVizCard,
      dashboard: dataVizCard.candidates[0]!,
      identity: IDENTITY,
      editor: closedEditor,
    };
    expect(await confirmAgentDashboardCard(confirmOpts)).toEqual({
      status: "failed",
      reason: "network",
    });
    expect(updateCalls).toBe(1);
    expect(invalidateSpy).not.toHaveBeenCalled();
    expect(await confirmAgentDashboardCard(confirmOpts)).toMatchObject({
      status: "confirmed",
      isUnsaved: false,
      unchanged: true,
    });
    expect(updateCalls).toBe(1);
    const saved = (storedRow.config as AvaPageData).content;
    const dataVizItems = saved.filter((item) => {
      return item.type === "DataViz";
    });
    expect(dataVizItems).toHaveLength(1);
    const props = dataVizItems[0]!.props as {
      id: string;
      columnBindings: { scopeKey: string };
    };
    expect(props.id).toBe(`DataViz-${dataVizCard.cardId}-${DASHBOARD_ID}`);
    expect(props.columnBindings.scopeKey).toBe(props.id);
    const getAllKey = DashboardClient.QueryKeys.getAll();
    const getByIdKey = DashboardClient.QueryKeys.getById({ id: DASHBOARD_ID });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: getAllKey });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: getByIdKey });
    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
  });

  it("delivers concurrent card, hosted, and buffered agent inserts through a real mounted DashboardEditBridge with Puck echo and logs exact receipt counts once each", async () => {
    let handles: BridgeHarnessHandles | undefined;
    const initialData = _makeTestPageData({ title: "Sales", ids: ["block-1", "block-2"] });
    const onReady = (readyHandles: BridgeHarnessHandles) => {
      handles = readyHandles;
    };

    const { rerender } = render(
      <DashboardEditorStateManager.Provider>
        <DashboardEditBridge pathname={EDIT_PATH}>
          <BridgeObserver onReady={onReady} />
        </DashboardEditBridge>
      </DashboardEditorStateManager.Provider>,
    );
    await waitFor(() => {
      expect(handles).toBeDefined();
    });

    let bufferedAgentPromise!: ReturnType<typeof addAgentDashboardBlock>;
    await act(async () => {
      bufferedAgentPromise = addAgentDashboardBlock({
        turn: {
          ...createTurnOptions(),
          apiMessages: [{
            __type: "ChatClientMessage",
            role: "user",
            content: "Add a heading to the current dashboard",
          }],
          workspaceId: WORKSPACE_ID,
          currentUser: createPartialDoubleForTest<User.T>({ id: "u-1" }),
          sessionId: "s-1",
          turnId: "agent-buffered-1",
          dashboardEditor: {
            activeDashboardId: DASHBOARD_ID,
            getState: () => {
              return handles!.stateRef.current;
            },
            route: handles!.bridge.getRoute(),
            bridge: handles!.bridge,
            dispatch: handles!.dispatch,
          },
          pageContext: {
            app: "dashboard",
            dashboard: { id: DASHBOARD_ID, name: "Sales", tiles: [] },
          },
        },
        cards: [],
        request: {
          dashboard: "current",
          block: { kind: "HeadingBlock", text: "Buffered agent block" },
        },
      });
    });

    await act(async () => {
      rerender(
        <DashboardEditorStateManager.Provider>
          <DashboardEditBridge pathname={EDIT_PATH}>
            <RealEditorChild
              dashboardId={DASHBOARD_ID}
              initialData={initialData}
              onReady={onReady}
            />
          </DashboardEditBridge>
        </DashboardEditorStateManager.Provider>,
      );
    });
    expect(await bufferedAgentPromise).toMatchObject({
      kind: "added_to_editor",
    });
    expect(handles!.stateRef.current.editorData?.content).toHaveLength(3);
    _expectAnalyticsBlockCount({ calls: 1, blockCountAfter: 3 });

    const card = AgentDashboardBlock.createEdit({
      proposal: {
        kind: "insert",
        block: { kind: "HeadingBlock", text: "Card block" },
        placement: { edge: "bottom", fallback: false },
      },
      candidates: [{ id: DASHBOARD_ID, name: "Sales" }],
    });
    const makeCardCall = () => {
      return confirmAgentDashboardCard({
        card,
        dashboard: card.candidates[0]!,
        identity: IDENTITY,
        editor: {
          activeDashboardId: DASHBOARD_ID,
          editorData: handles!.stateRef.current.editorData,
          dispatch: handles!.dispatch,
          bridge: handles!.bridge,
        },
      });
    };
    let cardPromise!: Promise<
      Array<Awaited<ReturnType<typeof makeCardCall>>>
    >;
    act(() => {
      cardPromise = Promise.all([makeCardCall(), makeCardCall()]);
    });
    const cardResults = await cardPromise;
    expect(cardResults[0]).toMatchObject({ status: "confirmed", isUnsaved: true });
    expect(handles!.stateRef.current.editorData?.content).toHaveLength(4);
    _expectAnalyticsBlockCount({ calls: 2, blockCountAfter: 4 });

    const hostedRoute = handles!.bridge.getRoute();
    const runHosted = () => {
      return applyHostedDashboardEdit(
        _buildHostedCall({ handles: handles!, editorRoute: hostedRoute }),
      );
    };
    let hostedPromise!: Promise<Array<Awaited<ReturnType<typeof runHosted>>>>;
    act(() => {
      hostedPromise = Promise.all([runHosted(), runHosted()]);
    });
    const hostedResults = await hostedPromise;
    expect(hostedResults[0]?.handled).toBe(true);
    expect(handles!.stateRef.current.editorData?.content).toHaveLength(5);
    _expectAnalyticsBlockCount({ calls: 3, blockCountAfter: 5 });
  });

  it.each(["rename", "insert"] as const)("describes a persisted matching %s with an unrelated dirty block", async (kind) => {
    let handles: BridgeHarnessHandles | undefined;
    const card = AgentDashboardBlock.createEdit({ proposal: kind === "rename" ? { kind: "rename", title: "Saved Q1" } : { kind: "insert", block: { kind: "HeadingBlock", text: "Matched" }, placement: { edge: "bottom", fallback: false } }, candidates: [{ id: DASHBOARD_ID, name: "Saved Q1" }] });
    const matchedId = `HeadingBlock-${card.cardId}-${DASHBOARD_ID}`;
    const savedData = _makeTestPageData({ title: "Saved Q1", ids: [matchedId, "block-1"] });
    render(<DashboardEditorStateManager.Provider><DashboardEditBridge pathname={EDIT_PATH}><RealEditorChild dashboardId={DASHBOARD_ID} initialData={savedData} onReady={(ready) => { handles = ready; }} /></DashboardEditBridge></DashboardEditorStateManager.Provider>);
    await waitFor(() => expect(handles?.stateRef.current.activeDashboardId).toBe(DASHBOARD_ID));
    act(() => handles!.dispatch.updateEditorData(_makeTestPageData({ title: "Saved Q1", ids: [matchedId, "block-1", "dirty-block"] })));
    let promise!: ReturnType<typeof confirmAgentDashboardCard>;
    act(() => { promise = confirmAgentDashboardCard({ card, dashboard: card.candidates[0]!, identity: IDENTITY, editor: { activeDashboardId: DASHBOARD_ID, editorData: handles!.stateRef.current.editorData, dispatch: handles!.dispatch, bridge: handles!.bridge } }); });
    const status = await promise;
    expect(status).toMatchObject({ status: "confirmed", unchanged: true, isUnsaved: true });
    render(<AgentDashboardStatusMessage status={status} />);
    expect(screen.getByText(/matched the open editor draft while the editor had unsaved changes/i)).toBeInTheDocument();
    const inputs = buildDashboardCardInputs({ turn: { ...createTurnOptions(), workspaceId: WORKSPACE_ID, currentUser: { id: "u-1" } as never, sessionId: "s-1" }, isHosted: false, mask: (text) => text });
    expect(inputs.dashboardCardLines?.[0]).toContain("matched the open editor draft while the editor had unsaved changes at confirmation time");
    expect(inputs.dashboardCardLines?.[0]).not.toMatch(/unsaved (title|item)/);
  });

  it("keeps dirty-unchanged rename UI and model recap historically accurate after discarding the unsaved draft", async () => {
    let handles: BridgeHarnessHandles | undefined;
    const savedData = _makeTestPageData({ title: "Saved Q1", ids: ["block-1"] });
    const onReady = (readyHandles: BridgeHarnessHandles) => {
      handles = readyHandles;
    };
    render(
      <DashboardEditorStateManager.Provider>
        <DashboardEditBridge pathname={EDIT_PATH}>
          <RealEditorChild
            dashboardId={DASHBOARD_ID}
            initialData={savedData}
            onReady={onReady}
          />
        </DashboardEditBridge>
      </DashboardEditorStateManager.Provider>,
    );
    await waitFor(() => {
      expect(handles?.stateRef.current.activeDashboardId).toBe(DASHBOARD_ID);
    });
    act(() => {
      handles!.dispatch.updateEditorData(
        _makeTestPageData({ title: "Draft Q2", ids: ["block-1"] }),
      );
    });
    expect(handles!.stateRef.current.hasUnsavedChanges).toBe(true);
    expect(handles!.bridge.isDirty?.()).toBe(true);
    const renameCard = AgentDashboardBlock.createEdit({
      proposal: { kind: "rename", title: "Draft Q2" },
      candidates: [{ id: DASHBOARD_ID, name: "Saved Q1" }],
    });
    let statusPromise!: ReturnType<typeof confirmAgentDashboardCard>;
    act(() => {
      statusPromise = confirmAgentDashboardCard({
        card: renameCard,
        dashboard: renameCard.candidates[0]!,
        identity: IDENTITY,
        editor: {
          activeDashboardId: DASHBOARD_ID,
          editorData: handles!.stateRef.current.editorData,
          dispatch: handles!.dispatch,
          bridge: handles!.bridge,
        },
      });
    });
    const status = await statusPromise;
    expect(status).toMatchObject({
      status: "confirmed",
      operation: "rename",
      unchanged: true,
      isUnsaved: true,
    });
    act(() => {
      handles!.dispatch.setActiveDashboard(undefined);
      handles!.dispatch.setActiveDashboard({
        dashboardId: DASHBOARD_ID,
        editorData: savedData,
      });
    });
    expect(handles!.stateRef.current.hasUnsavedChanges).toBe(false);
    render(<AgentDashboardStatusMessage status={status} />);
    expect(
      screen.getByText(
        "Confirmed the title matched the open editor draft while the editor had unsaved changes. Save the dashboard to keep unsaved changes.",
      ),
    ).toBeInTheDocument();
    const recap = formatDashboardCardLine(
      {
        kind: "confirmed",
        dashboardName: "Draft Q2",
        isUnsaved: true,
        operation: "rename",
        unchanged: true,
      },
      (text) => {
        return text;
      },
    );
    expect(recap).toBe(
      "<dashboard_card>Confirmed: title matched the open editor draft while the editor had unsaved changes at confirmation time.</dashboard_card>",
    );
  });
});
