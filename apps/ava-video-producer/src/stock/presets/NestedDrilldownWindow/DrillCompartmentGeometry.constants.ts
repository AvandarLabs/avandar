/**
 * Parent top centerline. Used by `useDrillParentCompartmentPresentation` and
 * `DrillParentSelectionFrame` for drawing, and by `DrillContextHeading` and
 * `useDrillDetailHeaderBounds` for fit edges.
 */
export const PARENT_COMPARTMENT_TOP = 174;

/**
 * Settled parent strip height for `useDrillParentCompartmentPresentation`
 * and the bottom edge used by `useDrillDetailHeaderBounds`.
 */
export const PARENT_COMPARTMENT_SETTLED_HEIGHT = 62;

/**
 * Detail top centerline for `DrillParentSelectionFrame`,
 * `SelectedSubgroupWindow`, and `DrillSubgroupCompartment`. It also supplies
 * the lower edge for `useDrillDetailHeaderBounds`.
 */
export const DETAIL_WINDOW_TOP = 294;

/**
 * Half of the default one-unit compartment stroke. Used for fit edges in
 * `useDrillParentCompartmentPresentation`, `DrillSubgroupCompartment`,
 * `DrillContextHeading`, and `useDrillDetailHeaderBounds`.
 */
export const COMPARTMENT_HALF_STROKE = 0.5;

/**
 * Height of a record slip before the selection opens. Used by
 * `getDrillRecordLayoutFromInputAndFrame` for drawing, and by `DrillRecord`,
 * which never lets a receding slip's label floor grow it past this height.
 */
export const RECORD_SLIP_START_HEIGHT = 40;
