import { CodePairRow } from "@/views/DataManagerApp/DataDictionaryView/CodeListEditor/CodePairRow/CodePairRow";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { CodePairIssue } from "@/views/DataManagerApp/DataDictionaryView/CodeListEditor/CodePairRow/CodePairRow";
import type { ReactNode } from "react";

/** Mutation callbacks passed from `CodePairList` to `CodePairRows`. */
export type CodePairActions = {
  reorderPairs: (
    pairs: DataDictionaryCodeList.Pair[],
    movedToIndex: number | undefined,
  ) => void;
  replacePairAt: (index: number, pair: DataDictionaryCodeList.Pair) => void;
  removePairAt: (index: number) => void;
  movePairBy: (index: number, offset: -1 | 1) => void;
};

type Props = {
  list: DataDictionary.CodeListDraft;
  canEdit: boolean;
  pairIssue: (index: number) => CodePairIssue | undefined;
  actions: CodePairActions;
  focusedIndex: number | undefined;
  onHandleFocused: () => void;
};

/** Renders the list of `CodePairRow` items inside `CodePairList`. */
export function CodePairRows({
  list,
  canEdit,
  pairIssue,
  actions,
  focusedIndex,
  onHandleFocused,
}: Readonly<Props>): ReactNode {
  return list.pairs.map((pair, index) => {
    const sortableId = `${list.id}-${index}`;
    return (
      <CodePairRow
        key={sortableId}
        sortableId={sortableId}
        pair={pair}
        index={index}
        isOrdered={list.isOrdered}
        canEdit={canEdit}
        shouldFocusHandle={focusedIndex === index}
        onHandleFocused={onHandleFocused}
        issue={pairIssue(index)}
        onChange={(nextPair) => {
          actions.replacePairAt(index, nextPair);
        }}
        onRemove={() => {
          actions.removePairAt(index);
        }}
        onMoveByOffset={(offset) => {
          actions.movePairBy(index, offset);
        }}
      />
    );
  });
}
