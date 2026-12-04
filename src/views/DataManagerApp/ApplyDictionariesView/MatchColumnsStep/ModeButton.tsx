import { Tooltip } from "@avandar/ui";
import { Button } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  label: string;
  tooltip: string;
  isSelected: boolean;
  isLocked: boolean;
  onSelect: () => void;
};

/** Single mode option button inside ModeSwitch, with explanatory tooltip. */
export function ModeButton(props: Readonly<Props>): ReactNode {
  return (
    <Tooltip multiline maw={280} position="bottom" label={props.tooltip}>
      <Button
        variant={props.isSelected ? "light" : "default"}
        justify="flex-start"
        fullWidth
        aria-pressed={props.isSelected}
        aria-disabled={props.isLocked || undefined}
        data-disabled={props.isLocked || undefined}
        onClick={() => {
          if (!props.isLocked) {
            props.onSelect();
          }
        }}
      >
        {props.label}
      </Button>
    </Tooltip>
  );
}
