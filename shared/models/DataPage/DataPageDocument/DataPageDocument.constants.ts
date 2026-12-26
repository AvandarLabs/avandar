/** Formatting mark types supported on inline text runs. */
export const DATA_PAGE_MARK_TYPES = [
  "bold",
  "italic",
  "underline",
  "strike",
  "code",
] as const;

/** Width constraints supported on container blocks. */
export const DATA_PAGE_CONTAINER_MAX_WIDTHS = [
  "narrow",
  "normal",
  "wide",
] as const;

/** Visual surface variants supported on container blocks. */
export const DATA_PAGE_CONTAINER_SURFACES = [
  "none",
  "subtle",
  "card",
  "info",
  "warning",
  "neutral",
] as const;

/** Page-wide width options. */
export const DATA_PAGE_STYLE_WIDTHS = ["narrow", "standard", "full"] as const;

/** Page-wide color theme options. */
export const DATA_PAGE_STYLE_THEMES = [
  "default",
  "ocean",
  "forest",
  "rose",
  "amber",
  "graphite",
] as const;

/** Page-wide typography options. */
export const DATA_PAGE_STYLE_TYPOGRAPHIES = [
  "system",
  "serif",
  "mono",
] as const;

/** Actions a gadget can trigger when a reader selects part of it. */
export const DATA_PAGE_GADGET_SELECT_ACTIONS = [
  "none",
  "filter",
  "openDataPage",
] as const;

/** Block types that never contain child blocks. */
export const DATA_PAGE_LEAF_BLOCK_TYPES = [
  "paragraph",
  "heading",
  "quote",
  "list",
  "code",
  "divider",
  "image",
  "gadget",
] as const;
