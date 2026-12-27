import { Tooltip } from "@mantine/core";
import { IconInfoCircle } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  label: string;
};

/** Info icon tooltip prompting the user to run a query before saving. */
export function RunQueryFirstHint(props: Readonly<Props>): ReactNode {
  return (
    <Tooltip label={props.label}>
      <IconInfoCircle size={16} />
    </Tooltip>
  );
}
