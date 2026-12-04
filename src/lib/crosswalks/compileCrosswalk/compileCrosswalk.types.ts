import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";
import type { CrosswalkColumn } from "$/models/crosswalks/CrosswalkColumn/CrosswalkColumn";
import type { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { CrosswalkSql } from "$/models/crosswalks/CrosswalkSql/CrosswalkSql";
import type { DictionaryMatch } from "$/models/dataDictionaries/DictionaryMatch/DictionaryMatch";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { CrosswalkDraftT } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft.types";

/** Something to tell the user about a combined dataset before it is saved. */
export type CrosswalkProblem =
  /**
   * The dataset is left out: its columns changed since it was mapped, or it
   * can no longer be read (its name is then its id).
   */
  | { kind: "columns_changed"; datasetId: Dataset.Id; datasetName: string }
  /**
   * The dataset is left out: a column the layout reads has a type that
   * cannot be stacked with the same column of the layout's first dataset.
   */
  | { kind: "column_types_differ"; datasetId: Dataset.Id; datasetName: string }
  /** Blocks: a Combine expression the combined dataset cannot run. */
  | {
      kind: "invalid_expression";
      layoutId: CrosswalkLayout.Id;
      columnId: CrosswalkColumn.Id;
    }
  /** The fill's code list is gone, so its values pass through unchanged. */
  | {
      kind: "missing_code_list";
      layoutId: CrosswalkLayout.Id;
      columnId: CrosswalkColumn.Id;
    }
  /** Blocks: no layout has a dataset to combine. */
  | { kind: "nothing_to_combine" }
  | { kind: "unconfirmed"; datasetCount: number }
  | { kind: "skipped"; datasetCount: number };

/** The combined dataset ready to save, or why it cannot be. */
export type CompileCrosswalkResult =
  | {
      status: "ready";
      sql: string;
      columns: Array<{ name: string; dataType: AvaDataType.T }>;
      bindings: Crosswalk.CombinePayload["bindings"];
      compiledCodeLists: Crosswalk.CompiledCodeList[];
      includedDatasetIds: Dataset.Id[];
      problems: CrosswalkProblem[];
    }
  | { status: "blocked"; problems: CrosswalkProblem[] };

/** Inputs accepted by `compileCrosswalk`. */
export type CompileCrosswalkOptions = Readonly<{
  draft: CrosswalkDraftT;
  datasetsById: ReadonlyMap<string, CrosswalkLayout.Dataset>;
  entriesById: ReadonlyMap<string, DictionaryMatch.Entry>;
}>;

/** Lookup table mapping code list IDs to their compiled entries. */
export type CodeListsById = CrosswalkSql.CodeLists["codeListsById"];

/** One layout's part of the compile: what it adds, and what it reports. */
export type LayoutPart = {
  sqlLayout: CrosswalkSql.Layout | undefined;
  problems: CrosswalkProblem[];
  unconfirmedCount: number;
};

/** Pairs of column IDs and fills for one layout. */
export type DraftFills = ReadonlyArray<
  readonly [string, CrosswalkMapping.Fill]
>;
