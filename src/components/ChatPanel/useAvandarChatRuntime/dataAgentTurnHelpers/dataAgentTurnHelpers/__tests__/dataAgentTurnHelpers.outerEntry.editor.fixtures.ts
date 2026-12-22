import { vi } from "vitest";
import { applyDashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import type { SubmitDashboardEditOptions } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { Mock } from "vitest";

type OuterEditor = {
  initial: string;
  route: { dashboardId: string; epoch: number };
  submit: Mock<(input: SubmitDashboardEditOptions) => Promise<"applied">>;
  read: () => string;
  getState: () => Pick<
    DashboardEditorAppState,
    "activeDashboardId" | "editorData"
  >;
};

/** Mutable document sink that applies the actual dashboard editor operation. */
export function makeOuterEditor(): OuterEditor {
  let editorData = upgradeAvaPageData({
    root: { props: { title: "Current" } },
    content: [],
  });
  const initial = JSON.stringify(editorData);
  const route = { dashboardId: "current-dashboard", epoch: 1 };
  const submit = vi.fn(async (input: SubmitDashboardEditOptions) => {
    editorData = applyDashboardEdit({
      data: editorData,
      edit: input.edit,
    }).data;
    return "applied" as const;
  });
  return {
    initial,
    route,
    submit,
    read: (): string => {
      return JSON.stringify(editorData);
    },
    getState: (): ReturnType<OuterEditor["getState"]> => {
      return { activeDashboardId: route.dashboardId, editorData };
    },
  };
}
