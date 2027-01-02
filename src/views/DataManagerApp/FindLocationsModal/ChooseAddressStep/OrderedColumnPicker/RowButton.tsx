import { ActionIcon } from "@avandar/ui";
import type { ReactNode } from "react";

type Props = Readonly<{
  id?: string;
  label: string;
  icon: ReactNode;
  isDisabled?: boolean;
  onClick: () => void;
}>;

/** One icon button of a column row, named by its tooltip. */
export function RowButton({
  isDisabled = false,
  id,
  label,
  onClick,
  icon,
}: Props): JSX.Element {
  return (
    <ActionIcon
      id={id}
      variant="subtle"
      color="neutral"
      size="sm"
      tooltip={label}
      aria-label={label}
      // `data-disabled` rather than `disabled`, so a column moved as far as it
      // goes does not drop keyboard focus from the button that moved it.
      data-disabled={isDisabled || undefined}
      onClick={() => {
        if (!isDisabled) {
          onClick();
        }
      }}
    >
      {icon}
    </ActionIcon>
  );
}
