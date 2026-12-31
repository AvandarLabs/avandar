import { Button } from "@mantine/core";
import type { ReactNode } from "react";

type Props = { onClick: () => void; children: ReactNode };

/** A button with words in the text toolbar. It keeps the words selected. */
export function ToolbarTextButton({ onClick, children }: Props): ReactNode {
  return (
    <Button
      variant="subtle"
      color="neutral"
      size="compact-sm"
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
