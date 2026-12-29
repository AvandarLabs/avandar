import { ResolutionAddInput } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/ResolutionAddInput";
import { ResolutionMapSelect } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/ResolutionMapSelect";
import type { ValueResolution } from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { AddedCodeConflict } from "@/views/DataManagerApp/ApplyDictionariesView/applyInputs/applyInputs";
import type { UnmatchedRow } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/buildUnmatchedRows";
import type { ReactNode } from "react";

type Props = {
  row: UnmatchedRow;
  resolution: ValueResolution | undefined;
  conflict: AddedCodeConflict | undefined;
  onResolve: (resolution: ValueResolution) => void;
};

/**
 * The Select or input a chosen action needs: an existing target value, or
 * the text to add.
 */
export function ResolutionDetail(props: Readonly<Props>): ReactNode {
  const { row, resolution, conflict, onResolve } = props;
  if (resolution?.action === "map") {
    return (
      <ResolutionMapSelect
        row={row}
        code={resolution.code}
        onResolve={onResolve}
      />
    );
  }
  if (resolution?.action === "add") {
    return (
      <ResolutionAddInput
        row={row}
        text={resolution.text}
        conflict={conflict}
        onResolve={onResolve}
      />
    );
  }
  return null;
}
