import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import {
  areDashboardSeedDocumentsEqual,
  areDashboardSeedVersionsEqual,
  getSeedVersionFromDashboard,
} from "@/views/DashboardApp/DashboardEditorStateManager/dashboardSeedVersionHelpers/dashboardSeedVersionHelpers";
import { getDashboardTitleFromPuckData } from "@/views/DashboardApp/DashboardEditorView/useDashboardPuckConfig/DashboardConfigHelpers";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { QueuedDashboardSave } from "./DashboardSaveQueue.types";
import type { DashboardEditorSeedVersion } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

/**
 * Saves an editor draft for `DashboardSaveQueue` unless someone else changed
 * the title or document it started from. A publish or access change also moves
 * the row version, and the draft is then saved over that newer row. Returns no
 * row on conflict.
 */
export async function saveUnlessDocumentChanged(
  options: Readonly<{
    entry: QueuedDashboardSave;
    expectedVersion: DashboardEditorSeedVersion;
    config: Dashboard.T["config"];
  }>,
): Promise<Dashboard.T | undefined> {
  const { entry, expectedVersion, config } = options;
  const savedRow = await entry.saveIfUnchangedAsync({
    dashboardId: entry.dashboardId,
    expectedVersion,
    name:
      getDashboardTitleFromPuckData(entry.savedData) ?? entry.dashboardTitle,
    config,
  });
  if (savedRow) {
    return savedRow;
  }
  const storedRow = await DashboardClient.getById({ id: entry.dashboardId });
  if (!storedRow) {
    return undefined;
  }
  const versions = {
    left: getSeedVersionFromDashboard(storedRow),
    right: expectedVersion,
  };
  // An unchanged version means the row was refused for another reason, such as
  // lost edit access, so saving again would be refused forever.
  return areDashboardSeedVersionsEqual(versions) ||
    !areDashboardSeedDocumentsEqual(versions)
    ? undefined
    : saveUnlessDocumentChanged({ ...options, expectedVersion: versions.left });
}
