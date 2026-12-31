import { Button } from "@mantine/core";
import { IconChevronDown } from "@tabler/icons-react";
import { clsx } from "clsx";
import css from "./FilterChipButton.module.css";
import type { ButtonProps } from "@mantine/core";
import type { ComponentPropsWithRef, ReactNode } from "react";

type Props = ButtonProps &
  ComponentPropsWithRef<"button"> & {
    isCompact: boolean;
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
  };

/**
 * The chip that opens a filter's popover. It passes on whatever the popover
 * gives the element it opens from.
 */
export function FilterChipButton({
  isCompact,
  isOpen,
  onOpenChange,
  className,
  ...buttonProps
}: Readonly<Props>): ReactNode {
  return (
    <Button
      {...buttonProps}
      variant="default"
      size={isCompact ? "compact-xs" : "sm"}
      h={isCompact ? 24 : undefined}
      className={clsx(css.filterChipButton, className)}
      classNames={{ label: css.filterChipButtonLabel }}
      rightSection={<IconChevronDown size={14} aria-hidden />}
      onClick={() => {
        onOpenChange(!isOpen);
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowDown") {
          event.preventDefault();
          onOpenChange(true);
        }
      }}
    />
  );
}
