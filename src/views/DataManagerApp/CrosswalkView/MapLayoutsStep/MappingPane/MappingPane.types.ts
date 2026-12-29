import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { CrosswalkSql } from "$/models/crosswalks/CrosswalkSql/CrosswalkSql";
import type { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type {
  CrosswalkAction,
  CrosswalkContext,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";
import type { Dispatch } from "react";

/** Shared props for MappingPane and its fill sub-components. */
export type MappingPaneProps = {
  draft: CrosswalkDraft.T;
  layout: CrosswalkDraft.Layout;
  column: CrosswalkDraft.Column;
  /** The layout's first dataset's columns, in column order. */
  sourceColumns: ReadonlyArray<{ name: string; dataType: AvaDataType.T }>;
  profilesBySourceColumn: ReadonlyMap<string, ColumnProfile.T>;
  dateFormatsBySourceColumn: ReadonlyMap<string, string>;
  context: CrosswalkContext;
  dispatch: Dispatch<CrosswalkAction>;
};

/** MappingPaneProps enriched with code list lookups and a fill setter. */
export type MappingPaneFillProps = MappingPaneProps & {
  lookups: CrosswalkSql.CodeLists;
  setFill: (fill: CrosswalkMapping.Fill) => void;
};
