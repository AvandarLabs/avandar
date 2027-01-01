/** Fields shared by both stored draft projections. */
export const DRAFT_COLUMNS =
  "data_page_id, document, revision, updated_at, updated_by";

/** Fields stored with the page type by current clients. */
export const DRAFT_COLUMNS_WITH_PAGE_TYPE =
  `${DRAFT_COLUMNS}, data_pages(page_type)` as const;
