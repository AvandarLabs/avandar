import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";

/** A pair's validation problem or warning, with the copy that explains it. */
export type CodePairIssue = {
  type: DataDictionary.DraftIssue["type"] | DataDictionary.DraftWarning["type"];
  message: string;
  /** An error blocks saving. A warning, like a missing target, does not. */
  severity: "error" | "warning";
};

/** Shared props for one editable row in `CodePairList`. */
export type CodePairRowProps = {
  /** A stable key for the sortable, since pairs have no id. */
  sortableId: string;
  pair: DataDictionaryCodeList.Pair;
  index: number;
  isOrdered: boolean;
  canEdit: boolean;
  /** Focuses the drag handle when the row mounts, after a reorder. */
  shouldFocusHandle: boolean;
  /** Called once the handle has taken focus, so the request is not reused. */
  onHandleFocused: () => void;
  issue: CodePairIssue | undefined;
  onChange: (pair: DataDictionaryCodeList.Pair) => void;
  onRemove: () => void;
  onMoveByOffset: (offset: -1 | 1) => void;
};
