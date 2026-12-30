import { useLingui } from "@lingui/react/macro";
import { Button, Popover } from "@mantine/core";
import css from "./GadgetToolbar.module.css";
import type { KeyboardEvent, ReactNode } from "react";

function useToolbarLabel(kind: string): string {
  const { t } = useLingui();
  return kind === "number"
    ? t`Edit number`
    : kind === "map"
      ? t`Edit map`
      : t`Edit chart`;
}

function _closeOnEscape({
  event,
  opened,
  setOpened,
}: {
  event: KeyboardEvent<HTMLButtonElement>;
  opened: boolean;
  setOpened: (open: boolean) => void;
}): void {
  if (opened && event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    setOpened(false);
  }
}

/** The editor's immediate settings for one block. */
export function GadgetToolbar({
  kind,
  opened,
  setOpened,
  children,
}: Readonly<{
  kind: string;
  opened: boolean;
  setOpened: (open: boolean) => void;
  children: ReactNode;
}>): ReactNode {
  const label = useToolbarLabel(kind);
  return (
    <div className={css.toolbar} data-gadget-toolbar="">
      <Popover
        opened={opened}
        onChange={setOpened}
        position="bottom-end"
        width={340}
        shadow="md"
        returnFocus
      >
        <Popover.Target>
          <Button
            variant="default"
            size="compact-sm"
            onClick={() => {
              return setOpened(!opened);
            }}
            onKeyDownCapture={(event) => {
              _closeOnEscape({ event, opened, setOpened });
            }}
          >
            {label}
          </Button>
        </Popover.Target>
        <Popover.Dropdown>{children}</Popover.Dropdown>
      </Popover>
    </div>
  );
}
