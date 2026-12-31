import { Outlet, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { DashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridge";
import { DashboardEditorReentryStateProbe } from "./DashboardEditorReentryStateProbe";
import type { ReactElement } from "react";

/** Keeps the workspace provider alive while the real routed view remounts. */
export function DashboardEditorReentryRouterShell(): ReactElement {
  const pathname = useRouterState({
    select: (state) => {
      return state.location.pathname;
    },
  });
  const [mounted, setMounted] = useState(true);
  return (
    <DashboardEditBridge pathname={pathname}>
      <DashboardEditorReentryStateProbe />
      <button
        type="button"
        onClick={() => {
          setMounted(false);
        }}
      >
        Unmount editor
      </button>
      <button
        type="button"
        onClick={() => {
          setMounted(true);
        }}
      >
        Mount editor
      </button>
      {mounted ? <Outlet /> : <div>Editor unmounted</div>}
    </DashboardEditBridge>
  );
}
