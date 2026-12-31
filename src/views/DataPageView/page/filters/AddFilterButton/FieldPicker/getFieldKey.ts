import type { DataPageFilters } from "@/models/DataPage/filters/DataPageFilters/DataPageFilters";

/** Tells one field from another, for example as the value of its option. */
export function getFieldKey(field: Readonly<DataPageFilters.Field>): string {
  return JSON.stringify(field.target);
}
