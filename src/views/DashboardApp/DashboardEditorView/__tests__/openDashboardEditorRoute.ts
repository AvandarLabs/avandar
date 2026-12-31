import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import type { Dashboard } from "$/models/Dashboard/Dashboard";

/** Reads the dashboard through the editor route's real loader. */
export async function openDashboardEditorRoute(
  dashboardId: Dashboard.Id,
): Promise<{ dashboard: Dashboard.T }> {
  const { Route } =
    await import("@/routes/_auth/$workspaceSlug/dashboards/edit/$dashboardId");
  const { loader } = Route.options;
  if (typeof loader !== "function") {
    throw new Error("The dashboard editor route must define a loader.");
  }
  const context = createPartialDoubleForTest<Parameters<typeof loader>[0]>({
    params: { workspaceSlug: "test", dashboardId },
  });
  return await loader(context);
}
