import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { applyDashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import type { DataAgentTurnOptions } from "../dataAgentConversation.types";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";
import type { SubmitDashboardEditOptions } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import type { Mock } from "vitest";

type FollowupEditor = {
  before: string;
  read: () => ReturnType<typeof upgradeAvaPageData>;
  submit: Mock<(input: SubmitDashboardEditOptions) => Promise<"applied">>;
};

/** Applies the actual editor mutation so forbidden follow-ups change bytes. */
export function makeFollowupEditor(name: string): FollowupEditor {
  let data = upgradeAvaPageData({
    root: { props: { title: name } },
    content: [],
  });
  const before = JSON.stringify(data);
  return {
    before,
    read: (): ReturnType<FollowupEditor["read"]> => {
      return data;
    },
    submit: vi.fn(async (input: SubmitDashboardEditOptions) => {
      data = applyDashboardEdit({ data, edit: input.edit }).data;
      return "applied" as const;
    }),
  };
}

/** Opens the confirmed dashboard without replacing its real edit bridge. */
export function attachFollowupEditor(options: {
  turn: DataAgentTurnOptions;
  candidate: AgentDashboardCandidate;
  editor: FollowupEditor;
}): void {
  const { turn, candidate, editor } = options;
  const route = { dashboardId: candidate.id, epoch: 1 };
  turn.pageContext = {
    app: "dashboard",
    dashboard: { ...candidate, tiles: [] },
  };
  turn.dashboardEditor = createPartialDoubleForTest<
    NonNullable<DataAgentTurnOptions["dashboardEditor"]>
  >({
    activeDashboardId: candidate.id,
    route,
    bridge: {
      getRoute: () => {
        return route;
      },
      submit: editor.submit,
    },
    getState: () => {
      return { editorData: editor.read() };
    },
  });
}
