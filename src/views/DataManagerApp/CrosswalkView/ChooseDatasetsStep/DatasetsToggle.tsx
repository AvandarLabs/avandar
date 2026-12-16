import { Plural } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import type { ReactNode, RefObject } from "react";

type Props = {
  count: number;
  isExpanded: boolean;
  nameId: string;
  detailsId: string;
  buttonRef: RefObject<HTMLButtonElement | null>;
  onToggle: () => void;
};

/** The dataset count, as the button that opens the layout's datasets. */
export function DatasetsToggle(props: Readonly<Props>): ReactNode {
  const Chevron = props.isExpanded ? IconChevronDown : IconChevronRight;
  return (
    <Button
      ref={props.buttonRef}
      variant="subtle"
      color="neutral"
      size="compact-sm"
      leftSection={<Chevron size={14} aria-hidden />}
      aria-expanded={props.isExpanded}
      aria-controls={props.isExpanded ? props.detailsId : undefined}
      aria-describedby={props.nameId}
      onClick={props.onToggle}
    >
      <Plural value={props.count} one="# dataset" other="# datasets" />
    </Button>
  );
}
