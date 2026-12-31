import type { ChatDashboardPosition } from "$/types/chat.types";
import type { DashboardSnapshot } from "./dashboardSnapshotHelpers";
import type { Placement } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";

/**
 * Translates a wire placement into a resolved `Placement`, or flags a missing
 * dashboard inventory (`"open_dashboard"`) or mismatched turn (`"stale"`).
 *
 * Use before queueing an editor edit or creating an agent confirmation card.
 */
export function getPlacementFromPosition(
  options: Readonly<{
    dashboardId: string;
    turnId: string;
    snapshot?: DashboardSnapshot;
    position?: ChatDashboardPosition;
  }>,
): Placement | "open_dashboard" | "stale" {
  const { dashboardId, turnId, snapshot, position } = options;
  if (position === undefined) {
    return { edge: "bottom", fallback: false };
  }
  if (position === "top" || position === "bottom") {
    return { edge: position, fallback: false };
  }
  if (!snapshot || snapshot.dashboardId !== dashboardId) {
    return "open_dashboard";
  }
  if (snapshot.turnId !== turnId) {
    return "stale";
  }
  const side = "before" in position ? "before" : "after";
  const token = "before" in position ? position.before : position.after;
  const anchor = snapshot.anchors.get(token);
  return anchor
    ? { side, anchorId: anchor.anchorId, ordinal: anchor.ordinal }
    : { edge: "bottom", fallback: true };
}
