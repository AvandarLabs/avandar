import { useLingui } from "@lingui/react/macro";
import { Group } from "@mantine/core";
import { ResolutionActionRadio } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/ResolutionActionRadio";
import type { ValueResolution } from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { UnmatchedRow } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/buildUnmatchedRows";
import type { ReactNode } from "react";

type ResolutionAction = ValueResolution["action"];

type Props = {
  row: UnmatchedRow;
  actions: readonly ResolutionAction[];
  labels: Readonly<Record<ResolutionAction, string>>;
  blockers: Readonly<Partial<Record<ResolutionAction, string>>>;
  current: ResolutionAction;
  onSelectAction: (action: ResolutionAction) => void;
};

/** Radio group choosing how to resolve one unmatched value. */
export function ResolutionRadioGroup(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { row, actions, labels, blockers, current, onSelectAction } = props;
  const { value, valueKey } = row.item;
  const columnName = row.column.name;
  return (
    <div
      role="radiogroup"
      aria-label={t`What to do with ${value} in ${columnName}`}
    >
      <Group gap="md">
        {actions.map((action) => {
          return (
            <ResolutionActionRadio
              key={action}
              name={`resolve-${row.column.id}-${valueKey}`}
              label={labels[action]}
              isChecked={current === action}
              blocker={blockers[action]}
              onSelect={() => {
                onSelectAction(action);
              }}
            />
          );
        })}
      </Group>
    </div>
  );
}
