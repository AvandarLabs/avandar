import { useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { ResolutionDetail } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/ResolutionDetail";
import { ResolutionRadioGroup } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/ResolutionRadioGroup";
import type {
  ApplyDictionariesAction,
  ValueResolution,
} from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { AddedCodeConflict } from "@/views/DataManagerApp/ApplyDictionariesView/applyInputs/applyInputs";
import type { UnmatchedRow } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/buildUnmatchedRows";
import type { Dispatch, ReactNode } from "react";

type Action = ValueResolution["action"];

type Props = {
  row: UnmatchedRow;
  resolution: ValueResolution | undefined;
  canEditDictionaries: boolean;
  /** Set when another value adds this value's code with another label. */
  conflict: AddedCodeConflict | undefined;
  dispatch: Dispatch<ApplyDictionariesAction>;
};

const CONVERTED_ACTIONS: readonly Action[] = ["keep", "map", "add", "empty"];
const REFERENCE_ACTIONS: readonly Action[] = ["keep", "add"];

/** The radio labels, by action. Keep reads differently without conversion. */
function useActionLabels(isConverting: boolean): Record<Action, string> {
  const { t } = useLingui();
  return {
    keep: isConverting ? t`Keep as is` : t`Leave unmapped`,
    map: t`Use an existing target value`,
    add: t`Add to list`,
    empty: t`Leave empty`,
  };
}

/** Why each action is unavailable for this value, if it is. */
function useBlockers({
  row,
  canEditDictionaries,
}: {
  row: UnmatchedRow;
  canEditDictionaries: boolean;
}): Partial<Record<Action, string>> {
  const { t } = useLingui();
  const { value } = row.item;
  let addBlocker: string | undefined;
  if (!canEditDictionaries) {
    addBlocker = t`Adding a value changes the dictionary, so it needs edit access to dictionaries.`;
  } else if (row.isInListWithoutLabel) {
    addBlocker = t`${value} is already in the list, with no target value. Add one on the dictionary.`;
  }
  const keepBlocker = row.cannotStayAsText
    ? t`This column becomes whole numbers, so this value can't stay as text.`
    : undefined;
  return { add: addBlocker, keep: keepBlocker };
}

/** The resolution an action starts with when it is chosen. */
function _startResolution({
  action,
  row,
}: {
  action: Action;
  row: UnmatchedRow;
}): ValueResolution {
  switch (action) {
    case "map": {
      const firstLabelled = row.codeList.pairs.find((pair) => {
        return pair.label.trim() !== "";
      });
      return { action: "map", code: firstLabelled?.code ?? "" };
    }
    case "add":
      return { action: "add", text: "" };
    case "keep":
    case "empty":
      return { action };
  }
}

/**
 * How one unmatched value is resolved: a radio group named by the value,
 * and, for Use an existing target value or Add to list, the Select or input
 * that completes it. Nothing chosen means the default: Keep as is, or Leave
 * empty for a value a whole-number column cannot keep.
 */
export function ResolutionControl(props: Readonly<Props>): ReactNode {
  const { row, dispatch } = props;
  const { valueKey } = row.item;
  const isConverting = row.pick.mode === "convert";
  const labels = useActionLabels(isConverting);
  const blockers = useBlockers({
    row,
    canEditDictionaries: props.canEditDictionaries,
  });
  // What the conversion does with no resolution stored: keep the value, or
  // empty it when a whole-number column cannot keep it.
  const current =
    props.resolution?.action ?? (row.cannotStayAsText ? "empty" : "keep");
  const resolve = (resolution: ValueResolution): void => {
    dispatch({
      type: "resolve_value",
      columnId: row.column.id,
      valueKey,
      resolution,
    });
  };
  return (
    <Stack gap={6}>
      <ResolutionRadioGroup
        row={row}
        actions={isConverting ? CONVERTED_ACTIONS : REFERENCE_ACTIONS}
        labels={labels}
        blockers={blockers}
        current={current}
        onSelectAction={(action) => {
          resolve(_startResolution({ action, row }));
        }}
      />
      <ResolutionDetail
        row={row}
        resolution={props.resolution}
        conflict={props.conflict}
        onResolve={resolve}
      />
    </Stack>
  );
}
