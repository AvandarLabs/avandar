import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";

/** Describes the condition a data page filter applies to a field. */
export type FilterTest =
  | { in: string[] }
  | { contains: string }
  | { from?: string; to?: string };

/** Records a resolved filter and its target for a gadget. */
export type AppliedFilter = {
  filterId: string;
  label: string;
  target: DataPageDocument.FieldTarget & { ignoreEnding?: string };
  test: FilterTest;
};

/** Carries a gadget selection that can filter other gadgets. */
export type Selection = {
  target: DataPageDocument.FieldTarget;
  test: FilterTest;
  label: string;
};
