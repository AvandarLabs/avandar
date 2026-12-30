import { useLingui } from "@lingui/react/macro";
import { Button, Popover } from "@mantine/core";
import type { ReactNode } from "react";
import css from "./GadgetToolbar.module.css";

/** The editor's immediate settings for one block. */
export function GadgetToolbar({ kind, opened, setOpened, children }: Readonly<{ kind: string; opened: boolean; setOpened: (open: boolean) => void; children: ReactNode }>): ReactNode {
  const { t } = useLingui();
  const label = kind === "number" ? t`Edit number` : kind === "map" ? t`Edit map` : t`Edit chart`;
  return (
    <div className={css.toolbar} data-gadget-toolbar="">
      <Popover opened={opened} onChange={setOpened} position="bottom-end" width={340} shadow="md" returnFocus>
        <Popover.Target>
          <Button
            variant="default"
            size="compact-sm"
            onClick={() => setOpened(!opened)}
            onKeyDownCapture={(event) => {
              if (opened && event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                setOpened(false);
              }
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
