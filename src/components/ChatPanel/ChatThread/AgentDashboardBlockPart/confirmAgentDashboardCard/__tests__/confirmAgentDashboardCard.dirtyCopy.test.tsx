// @vitest-environment happy-dom
import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UserClient } from "@/clients/UserClient";
import { AgentDashboardCardStore } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import { AgentDashboardStatusMessage } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardStatusMessage";
import {
  RealEditorChild,
  type BridgeHarnessHandles,
} from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard/__tests__/realBridgeTestHarness";
import { confirmAgentDashboardCard } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard/confirmAgentDashboardCard";
import { buildDashboardCardInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/agentTurnDashboardHelpers/agentTurnDashboardHelpers";
import { createTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.fixtures";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { render } from "@/test-utils";
import { DashboardColumnBindingPreparation } from "@/views/DashboardApp/AvaPage/utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import { DashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridge";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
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

describe("confirmAgentDashboardCard copy for unchanged edits in a dirty editor", () => {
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

  it.each(["rename", "insert"] as const)(
    "reports that a matching %s matched the draft while the editor had unsaved changes, even when only an unrelated block is dirty",
    async (kind) => {
      let handles: BridgeHarnessHandles | undefined;
      const card = AgentDashboardBlock.createEdit({
        proposal:
          kind === "rename"
            ? { kind: "rename", title: "Saved Q1" }
            : {
                kind: "insert",
                block: { kind: "HeadingBlock", text: "Matched" },
                placement: { edge: "bottom", fallback: false },
              },
        candidates: [{ id: DASHBOARD_ID, name: "Saved Q1" }],
      });
      const matchedId = `HeadingBlock-${card.cardId}-${DASHBOARD_ID}`;
      const savedData = _makeTestPageData({
        title: "Saved Q1",
        ids: [matchedId, "block-1"],
      });
      render(
        <DashboardEditorStateManager.Provider>
          <DashboardEditBridge pathname={EDIT_PATH}>
            <RealEditorChild
              dashboardId={DASHBOARD_ID}
              initialData={savedData}
              onReady={(ready) => {
                handles = ready;
              }}
            />
          </DashboardEditBridge>
        </DashboardEditorStateManager.Provider>,
      );
      await waitFor(() => {
        expect(handles?.stateRef.current.activeDashboardId).toBe(DASHBOARD_ID);
      });
      act(() => {
        return handles!.dispatch.updateEditorData(
          _makeTestPageData({
            title: "Saved Q1",
            ids: [matchedId, "block-1", "dirty-block"],
          }),
        );
      });
      let promise!: ReturnType<typeof confirmAgentDashboardCard>;
      act(() => {
        promise = confirmAgentDashboardCard({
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
      });
      const status = await promise;
      expect(status).toMatchObject({
        status: "confirmed",
        unchanged: true,
        isUnsaved: true,
      });
      render(<AgentDashboardStatusMessage status={status} />);
      expect(
        screen.getByText(
          /matched the open editor draft while the editor had unsaved changes/i,
        ),
      ).toBeInTheDocument();
      const inputs = buildDashboardCardInputs({
        turn: {
          ...createTurnOptions(),
          workspaceId: WORKSPACE_ID,
          currentUser: { id: "u-1" } as never,
          sessionId: "s-1",
        },
        isHosted: false,
        mask: (text) => {
          return text;
        },
      });
      expect(inputs.dashboardCardLines?.[0]).toContain(
        "matched the open editor draft while the editor had unsaved changes at confirmation time",
      );
      expect(inputs.dashboardCardLines?.[0]).not.toMatch(
        /unsaved (title|item)/,
      );
    },
  );

  it("keeps dirty-unchanged rename UI and model recap historically accurate after discarding the unsaved draft", async () => {
    let handles: BridgeHarnessHandles | undefined;
    const savedData = _makeTestPageData({
      title: "Saved Q1",
      ids: ["block-1"],
    });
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
    const [storedCard] = AgentDashboardCardStore.listUnreported(IDENTITY);
    render(<AgentDashboardStatusMessage status={storedCard!.status} />);
    expect(
      screen.getByText(
        "Confirmed the title matched the open editor draft while the editor had unsaved changes. Save the dashboard to keep unsaved changes.",
      ),
    ).toBeInTheDocument();
    const inputs = buildDashboardCardInputs({
      turn: {
        ...createTurnOptions(),
        workspaceId: WORKSPACE_ID,
        currentUser: { id: "u-1" } as never,
        sessionId: "s-1",
      },
      isHosted: false,
      mask: (text) => {
        return text;
      },
    });
    expect(inputs.dashboardCardLines?.[0]).toBe(
      "<dashboard_card>Confirmed: title matched the open editor draft while the editor had unsaved changes at confirmation time.</dashboard_card>",
    );
  });
});
