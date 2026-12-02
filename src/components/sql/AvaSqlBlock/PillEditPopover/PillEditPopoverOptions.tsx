import { Combobox } from "@mantine/core";
import type { ReactNode } from "react";

/**
 * Option displayed in `PillEditPopover`, pairing its UI label with the quoted
 * SQL fragment inserted when selected.
 */
export type PillEditOption = {
  value: string;
  /** Replacement text including surrounding quotes. */
  insert: string;
  label: string;
  group?: string;
};

type Props = {
  ungrouped: readonly PillEditOption[];
  grouped: ReadonlyMap<string, PillEditOption[]>;
};

/** Renders ungrouped and dataset-grouped Combobox options for a SQL pill. */
export function PillEditPopoverOptions(props: Readonly<Props>): ReactNode {
  return (
    <Combobox.Options>
      {props.ungrouped.map((opt) => {
        return (
          <Combobox.Option key={opt.value} value={opt.value}>
            {opt.label}
          </Combobox.Option>
        );
      })}
      {Array.from(props.grouped.entries()).map(([groupName, opts]) => {
        return (
          <Combobox.Group key={groupName} label={groupName}>
            {opts.map((opt) => {
              return (
                <Combobox.Option key={opt.value} value={opt.value}>
                  {opt.label}
                </Combobox.Option>
              );
            })}
          </Combobox.Group>
        );
      })}
    </Combobox.Options>
  );
}
