import { Tooltip } from "@avandar/ui";
import { Radio } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  name: string;
  label: string;
  isChecked: boolean;
  blocker: string | undefined;
  onSelect: () => void;
};

/** Radio option for resolving an unmatched value, with optional tooltip. */
export function ResolutionActionRadio(props: Readonly<Props>): ReactNode {
  const radio = (
    <Radio
      size="xs"
      name={props.name}
      label={props.label}
      checked={props.isChecked}
      disabled={props.blocker !== undefined}
      onChange={props.onSelect}
    />
  );
  return props.blocker ? (
    <Tooltip multiline maw={280} label={props.blocker}>
      <span>{radio}</span>
    </Tooltip>
  ) : (
    radio
  );
}
