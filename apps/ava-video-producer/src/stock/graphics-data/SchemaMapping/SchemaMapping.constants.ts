/** Top edge of each schema mapping panel. */
export const PANEL_TOP = 133;
/** Width of each schema mapping panel. */
export const PANEL_WIDTH = 298;
/** Height of each schema mapping panel. */
export const PANEL_HEIGHT = 373;
/** Horizontal inset of the schema panel title. */
export const TITLE_INSET = 26;
/** Baseline of the schema panel title. */
export const TITLE_Y = 177;
/** Vertical position of the schema panel title divider. */
export const DIVIDER_Y = 202;
/** Vertical center of the first schema field row. */
export const FIRST_ROW_Y = 242;
/** Vertical distance between schema field rows. */
export const ROW_STEP = 68;
/** Horizontal inset of a schema field row within its panel. */
export const ROW_INSET = 18;
/** Width of a schema field row. */
export const ROW_WIDTH = 262;
/** Height of a schema field row. */
export const ROW_HEIGHT = 46;
/** Offset used to center a schema field row vertically. */
export const ROW_HALF_HEIGHT = 22;
/** Horizontal inset of a field name within its schema row. */
export const FIELD_INSET = 14;
/** Baseline offset of a field name from its row center. */
export const FIELD_BASELINE = 6;
/** Horizontal inset of a field type from the schema row edge. */
export const TYPE_INSET = 16;
/** Baseline offset of a field type from its row center. */
export const TYPE_BASELINE = 5;
/** Frame when source schema field rows begin arriving. */
export const SOURCE_ROW_CUE = 18;
/** Frame when target schema field rows begin arriving. */
export const TARGET_ROW_CUE = 22;
/** Width reserved at the right of a target row for its type label. */
export const TYPE_SLOT_WIDTH = 70;
/** Gap kept between the target name slot and the type slot. */
export const NAME_TYPE_GAP = 8;
/** Width available to a target name before the type slot begins. */
export const TARGET_NAME_SLOT_WIDTH =
  ROW_WIDTH - FIELD_INSET - TYPE_INSET - TYPE_SLOT_WIDTH - NAME_TYPE_GAP;
/** Frame when the first source row highlights for tracing. */
export const HIGHLIGHT_CUE = 40;
/** Frame stagger between successive row highlights. */
export const HIGHLIGHT_STEP = 19;
/** Frame stagger for a three-row mapping, so its last trace seats by f77. */
export const THREE_ROW_HIGHLIGHT_STEP = 11;
/** Frames between a row highlight and its trace starting. */
export const TRACE_OFFSET = 4;
/** Content frames a trace takes, before tempo scaling. */
export const TRACE_DURATION = 11;
/** Opacity factor a completed rail settles to once its row is done. */
export const COMPLETED_RAIL_FACTOR = 0.6;
/** Vertical baseline of the schema mapping caption. */
export const CAPTION_Y = 553;
