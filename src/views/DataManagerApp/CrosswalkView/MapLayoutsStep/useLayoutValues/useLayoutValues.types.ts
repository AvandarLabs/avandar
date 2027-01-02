import type { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";
import type { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type {
  CrosswalkAction,
  CrosswalkContext,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";
import type { Dispatch } from "react";

/** What one read of a layout learns. */
export type LayoutValuesRead = {
  /** The source profiles, each named as the layout spells its column. */
  sources: readonly ColumnProfile.T[];
  profilesBySourceColumn: ReadonlyMap<string, ColumnProfile.T>;
  referenceProfiles: readonly ColumnProfile.T[];
  dateFormatsBySourceColumn: ReadonlyMap<string, string>;
};

/** The datasets a layout's read profiles. */
export type ReadPlan = {
  layoutId: CrosswalkLayout.Id;
  /** The layout's column names: the spelling every result is keyed by. */
  columnNames: readonly string[];
  source: CrosswalkLayout.Dataset;
  reference: CrosswalkLayout.Dataset | undefined;
};

/** Inputs to `useLayoutValues`. */
export type UseLayoutValuesOptions = {
  draft: CrosswalkDraft.T;
  layoutId: CrosswalkLayout.Id | undefined;
  /** Layouts already read this session, from the reducer's state. */
  readLayoutIds: readonly CrosswalkLayout.Id[];
  context: CrosswalkContext;
  dispatch: Dispatch<CrosswalkAction>;
};
