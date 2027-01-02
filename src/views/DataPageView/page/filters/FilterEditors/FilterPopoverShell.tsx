import { Popover } from "@mantine/core";
import css from "./FilterPopoverShell.module.css";
import type { PopoverProps } from "@mantine/core";
import type { KeyboardEvent, ReactElement, ReactNode } from "react";

type Props = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Closes it from the keyboard, and gives focus back to what opened it. */
  onEscape: () => void;
  /** What the popover is called when it is read out. */
  label: string;
  /** The button that opens it. */
  target: ReactElement;
  /**
   * False inside another popover, which would take a press on this one as a
   * press outside itself. It is then placed against the window, so that a
   * popover that scrolls does not cut it off, and is no taller than the room
   * the window has for it.
   */
  withinPortal?: boolean;
  /** The side of the button it opens on, unless that one has no room. */
  position?: "bottom-start" | "top-start";
  boundary?: HTMLElement | null;
  width?: number;
  children: ReactNode;
};

function _closeOnEscape({
  event,
  onEscape,
}: {
  event: KeyboardEvent;
  onEscape: () => void;
}): void {
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    onEscape();
  }
}

const FILTER_POPOVER_MIDDLEWARES = {
  flip: true,
  shift: { padding: 16 },
  // Against the window, scrolling the page brings nothing into reach.
  size: { padding: 16 },
};

function _getMiddlewares(
  boundary: Props["boundary"],
): PopoverProps["middlewares"] {
  if (!boundary) {
    return FILTER_POPOVER_MIDDLEWARES;
  }
  const options = { boundary, padding: 16 };
  return {
    flip: options,
    shift: options,
    size: {
      ...options,
      apply: ({ availableHeight, elements }) => {
        elements.floating.style.maxHeight = `${availableHeight}px`;
      },
    },
  };
}

/** The popover that a filter's chip and "Add page filter" open. */
export function FilterPopoverShell({
  isOpen,
  onOpenChange,
  onEscape,
  label,
  target,
  withinPortal = true,
  position = "bottom-start",
  boundary,
  width,
  children,
}: Readonly<Props>): ReactNode {
  return (
    <Popover
      opened={isOpen}
      withinPortal={withinPortal}
      floatingStrategy={withinPortal ? "absolute" : "fixed"}
      onChange={onOpenChange}
      position={position}
      width={width ? `calc(${width}px)` : "var(--filter-popover-width)"}
      middlewares={_getMiddlewares(boundary)}
      preventPositionChangeWhenVisible={false}
      trapFocus
      dismissMode="legacy"
      clickOutsideCapture
      closeOnEscape={false}
      returnFocus={false}
    >
      <Popover.Target>{target}</Popover.Target>
      <Popover.Dropdown
        className={css.filterPopoverDropdown}
        data-filter-popover
        data-fixed={withinPortal ? undefined : true}
        aria-label={label}
        // Otherwise the dialog takes the name of the button that opened it. An
        // empty list is what turns that off: `undefined` is dropped.
        aria-labelledby=""
        onKeyDownCapture={(event) => {
          _closeOnEscape({ event, onEscape });
        }}
      >
        {children}
      </Popover.Dropdown>
    </Popover>
  );
}
