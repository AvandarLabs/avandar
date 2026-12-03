/**
 * Shared authored text, tray, connector, and tab geometry for
 * `getWorkspaceCapacityTextSlots` and Workspace Capacity Extension painters.
 */
export const WorkspaceCapacityTextGeometry = {
  /** Fixed viewBox dimensions for WorkspaceCapacityExtension. */
  canvas: { width: 960, height: 600 },
  /** Default SVG stroke half-width used by unscaled shapes and boxes. */
  halfStroke: 0.5,
  /** Persistent tray frame vertical limits and horizontal origin. */
  tray: {
    startX: 80,
    topY: 220,
    bottomY: 390,
  },
  /** Physical resource tab dimensions, stride, corner, and arrival y bounds. */
  tabs: {
    startX: 90,
    strideX: 86,
    seatedY: 240,
    arrivalStartY: 433,
    arrivalSettledY: 419,
    width: 78,
    height: 132,
    corner: 6,
  },
  /** Horizontal gap from pending caption right edge to first request tab. */
  pendingConnectorGap: 16,
  /** Width subtracted from requestX to obtain the pending caption width. */
  pendingWidthInset: 84,
  /** Top workspace title placement. */
  workspace: { x: 60, y: 45, width: 840, fontSize: 18 as const, maxLines: 2 },
  /** Left capacity label placement. */
  capacity: { x: 60, y: 95, width: 430, fontSize: 12 as const, maxLines: 3 },
  /** Right allowance label placement. */
  allowance: { x: 520, y: 95, width: 380, fontSize: 12 as const, maxLines: 3 },
  /** Authored choice caption placement. */
  choice: { x: 60, y: 158, width: 840, fontSize: 16 as const, maxLines: 1 },
  /** Retained-work caption directly above the tray. */
  retained: { x: 80, y: 191, width: 800, fontSize: 14 as const, maxLines: 1 },
  /** Footer disclaimer caption below the pending area. */
  example: { x: 60, y: 577, width: 840, fontSize: 14 as const, maxLines: 1 },
  /** Pending caption placement beside the first requested tab. */
  pending: (requestX: number) => {
    return {
      x: 60,
      y: 438,
      width: requestX - 84,
      fontSize: 12 as const,
      maxLines: 7,
    };
  },
  /** Tab-local numeric badge placement inside each 78 by 132 resource tab. */
  tabBadge: { x: 10, y: 18, width: 58, fontSize: 14 as const, maxLines: 1 },
  /** Tab-local resource name placement inside each 78 by 132 resource tab. */
  tabLabel: { x: 5, y: 36, width: 68, fontSize: 12 as const, maxLines: 6 },
} as const;
