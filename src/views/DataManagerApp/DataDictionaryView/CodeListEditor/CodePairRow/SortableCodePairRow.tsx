import { useSortable } from "@dnd-kit/react/sortable";
import { CodePairDragHandle } from "@/views/DataManagerApp/DataDictionaryView/CodeListEditor/CodePairRow/CodePairDragHandle";
import { CodePairRowBody } from "@/views/DataManagerApp/DataDictionaryView/CodeListEditor/CodePairRow/CodePairRowBody";
import type { CodePairRowProps } from "@/views/DataManagerApp/DataDictionaryView/CodeListEditor/CodePairRow/CodePairRow.types";
import type { ReactNode } from "react";

type Props = CodePairRowProps;

/** A row of an ordered list that can be edited, so it can be reordered. */
export function SortableCodePairRow(props: Readonly<Props>): ReactNode {
  const sortable = useSortable({
    id: props.sortableId,
    index: props.index,
  });

  return (
    <CodePairRowBody
      {...props}
      liRef={sortable.ref}
      isDragging={sortable.isDragging}
      hasHandle
      renderHandle={(valueName) => {
        return (
          <CodePairDragHandle
            valueName={valueName}
            dragHandleRef={sortable.handleRef}
            isDragging={sortable.isDragging}
            shouldFocus={props.shouldFocusHandle}
            onFocused={props.onHandleFocused}
            onMoveByOffset={props.onMoveByOffset}
          />
        );
      }}
    />
  );
}
