import { SuggestionActions } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/SuggestionActions";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { MappingPaneFillProps } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/MappingPane.types";
import type { ReactNode } from "react";

type Props = MappingPaneFillProps & {
  status: CrosswalkMapping.Status | undefined;
};

/** Accept or Reject while the column's fill is a suggestion. */
export function SuggestionSlot(props: Readonly<Props>): ReactNode {
  const { layout, column, dispatch } = props;
  if (props.status !== "suggested") {
    return null;
  }
  return (
    <SuggestionActions
      columnName={column.name}
      onAccept={() => {
        dispatch({
          type: "suggestion_accepted",
          layoutId: layout.id,
          columnId: column.id,
        });
      }}
      onReject={() => {
        dispatch({
          type: "suggestion_rejected",
          layoutId: layout.id,
          columnId: column.id,
        });
      }}
    />
  );
}
