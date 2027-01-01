import { Radio } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";
import css from "./PageSetupWidthRow.module.css";
import type { TablerIcon } from "@tabler/icons-react";
import type { ReactNode } from "react";

/** Displays one width option and its current selection state. */
export function PageSetupWidthRow({
  option,
  selected,
}: {
  option: { value: string; label: string; note: string; Icon: TablerIcon };
  selected: boolean;
}): ReactNode {
  const { value, label, note, Icon } = option;
  return (
    <Radio.Card value={value} className={css.pageSetupWidthRow}>
      <Icon size={16} aria-hidden />
      <span className={selected ? css.pageSetupWidthRowSelected : undefined}>
        {label}
      </span>
      <span className={css.pageSetupWidthRowNote}>{note}</span>
      {selected ? <IconCheck size={16} aria-hidden /> : null}
    </Radio.Card>
  );
}
