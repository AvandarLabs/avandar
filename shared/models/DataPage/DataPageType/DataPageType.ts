const DATA_PAGE_TYPES = {
  blank: true,
  dashboard: true,
  article: true,
  wrapup: true,
  donor_report: true,
} as const;

/** The starting format carried on a page row, without restricting its content. */
export type DataPageType = keyof typeof DATA_PAGE_TYPES;

/** The page types in the order shown in the page chooser. */
export const DataPageTypes = Object.keys(
  DATA_PAGE_TYPES,
) as readonly DataPageType[];

/** Checks whether a stored value is a supported data page type. */
export function isDataPageType(value: unknown): value is DataPageType {
  return typeof value === "string" && Object.hasOwn(DATA_PAGE_TYPES, value);
}
