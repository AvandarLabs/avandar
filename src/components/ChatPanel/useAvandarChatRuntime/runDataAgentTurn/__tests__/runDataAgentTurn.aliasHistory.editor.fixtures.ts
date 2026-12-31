import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { applyDashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import { DASHBOARD_ID } from "./runDataAgentTurn.fixtures";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { SubmitDashboardEditOptions } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { Mock } from "vitest";

type AliasEditorHarness = {
  initial: string;
  submit: Mock<(input: SubmitDashboardEditOptions) => Promise<"applied">>;
  editor: NonNullable<DataAgentTurnOptions["dashboardEditor"]>;
  read: () => DashboardEditorAppState["editorData"];
};

function _initialAliasState(name: string): DashboardEditorAppState {
  return {
    activeDashboardId: DASHBOARD_ID,
    editorData: upgradeAvaPageData({
      root: { props: { title: name } },
      content: [],
    }),
    editorRevision: 1,
    hasUnsavedChanges: false,
    appendedBlockIds: [],
  };
}

function _aliasEditorBindings(options: {
  read: () => DashboardEditorAppState;
  submit: AliasEditorHarness["submit"];
}): AliasEditorHarness["editor"] {
  const route = { dashboardId: DASHBOARD_ID, epoch: 1 };
  return createPartialDoubleForTest<AliasEditorHarness["editor"]>({
    activeDashboardId: DASHBOARD_ID,
    route,
    bridge: {
      getRoute: () => {
        return route;
      },
      submit: options.submit,
    },
    dispatch: {},
    getState: options.read,
  });
}

/** Editor sink whose real operation makes unintended delivery observable. */
export function makeAliasEditor(name: string): AliasEditorHarness {
  let state = _initialAliasState(name);
  const initial = JSON.stringify(state.editorData);
  const submit = vi.fn(async (input: SubmitDashboardEditOptions) => {
    const changed = applyDashboardEdit({
      data: state.editorData!,
      edit: input.edit,
    });
    state = {
      ...state,
      editorData: changed.data,
      hasUnsavedChanges: changed.changed,
    };
    return "applied" as const;
  });
  const editor = _aliasEditorBindings({
    read: () => {
      return state;
    },
    submit,
  });
  return {
    initial,
    submit,
    editor,
    read: (): DashboardEditorAppState["editorData"] => {
      return structuredClone(state.editorData);
    },
  };
}
