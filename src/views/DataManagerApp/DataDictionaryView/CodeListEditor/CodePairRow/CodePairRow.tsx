import { CodePairRowBody } from "@/views/DataManagerApp/DataDictionaryView/CodeListEditor/CodePairRow/CodePairRowBody";
import { SortableCodePairRow } from "@/views/DataManagerApp/DataDictionaryView/CodeListEditor/CodePairRow/SortableCodePairRow";
import type {
  CodePairIssue,
  CodePairRowProps,
} from "@/views/DataManagerApp/DataDictionaryView/CodeListEditor/CodePairRow/CodePairRow.types";
import type { ReactNode } from "react";

type Props = CodePairRowProps;

/**
 * One value in a code list: its code, a two-way arrow, its label, the other
 * spellings that also mean it, and whether it stands for a missing answer.
 * Every control is named after its row number, so a screen reader user
 * knows which value they are in.
 *
 * Only rows that can be reordered register as sortable. A sortable row
 * without a drag handle would make its whole `li` a focusable button around
 * the inputs, so the other rows stay plain list items.
 */
export function CodePairRow(props: Readonly<Props>): ReactNode {
  if (props.isOrdered && props.canEdit) {
    return <SortableCodePairRow {...props} />;
  }
  return (
    <CodePairRowBody
      {...props}
      isDragging={false}
      hasHandle={false}
      renderHandle={() => {
        return null;
      }}
    />
  );
}

export type { CodePairIssue };
