import type { FilterableField } from "$/models/DataPage/filters/DataPageFilters/DataPageFilters";

/** Tells one field from another, for example as the value of its option. */
export function getFieldKey(field: Readonly<FilterableField>): string {
  return JSON.stringify(field.target);
}
