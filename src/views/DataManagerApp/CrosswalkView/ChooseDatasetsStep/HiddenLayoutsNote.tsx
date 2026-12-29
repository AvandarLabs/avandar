import { Plural } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  hiddenLayoutCount: number;
};

/**
 * How many layouts hold only datasets the user can't open. They are not
 * listed, and a save leaves them as they are.
 */
export function HiddenLayoutsNote({
  hiddenLayoutCount,
}: Readonly<Props>): ReactNode {
  return (
    <Text size="sm" c="dimmed">
      <Plural
        value={hiddenLayoutCount}
        one="# layout holds only datasets you can't open. It stays as it is when you save."
        other="# layouts hold only datasets you can't open. They stay as they are when you save."
      />
    </Text>
  );
}
