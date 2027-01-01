/** Identifies a difference for the dry-run report and the app's conversion copy. */
export type ConversionChangeKind =
  | "block_hidden"
  | "block_unknown"
  | "header_text_hidden"
  | "web_address"
  | "filter_removed"
  | "filter_merged"
  | "numbers_may_change"
  | "share_of_total"
  | "filter_text_pattern"
  | "filter_turned_off"
  | "filter_not_followed"
  | "filter_kept_in_query"
  | "filter_own_wins"
  | "width_changed"
  | "spacing_changed"
  | "rows_stacked"
  | "phone_order"
  | "filter_moved"
  | "chart_settings_unreadable"
  | "chart_became_visible"
  | "chart_bindings_cleared"
  | "old_form_in_column"
  | "id_changed";

/** Describes one difference a page owner may see after conversion. */
export type ConversionChange = {
  blockId?: string;
  kind: ConversionChangeKind;
  /** English text for the report. The app chooses its own copy from kind. */
  detail: string;
};
