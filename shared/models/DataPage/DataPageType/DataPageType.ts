import { objectKeys } from "@avandar/utils";

const DATA_PAGE_TYPES = {
  blank: true,
  dashboard: true,
  article: true,
  wrapup: true,
  donor_report: true,
} as const;

/** The format that supplies a page’s starting content. */
export type DataPageType = keyof typeof DATA_PAGE_TYPES;

/** The page types in the order shown in the page chooser. */
export const DataPageTypes: readonly DataPageType[] =
  objectKeys(DATA_PAGE_TYPES);

/** Checks whether a stored value is a supported data page type. */
export function isDataPageType(value: unknown): value is DataPageType {
  return typeof value === "string" && Object.hasOwn(DATA_PAGE_TYPES, value);
}
