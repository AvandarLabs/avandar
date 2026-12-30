import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";

export type FilterTest =
  | { in: string[] }
  | { contains: string }
  | { from?: string; to?: string };

export type AppliedFilter = {
  filterId: string;
  label: string;
  target: DataPageDocument.FieldTarget & { ignoreEnding?: string };
  test: FilterTest;
};

export type Selection = {
  target: DataPageDocument.FieldTarget;
  test: FilterTest;
  label: string;
};
