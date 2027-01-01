import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Button, Popover } from "@mantine/core";
import { useRef } from "react";
import { AnimationTheme } from "@/config/Theme";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import { useRoomierSide } from "@/views/DataPageView/page/filters/useRoomierSide/useRoomierSide";
import css from "./GadgetToolbar.module.css";
import type { KeyboardEvent, ReactNode } from "react";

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

// It only fades: moving into place would leave a transform behind,
// which keeps a list opened from in here inside this box.
const POPOVER_TRANSITION = {
  ...AnimationTheme.mantine.popover,
  transition: "fade",
} as const;

type Props = {
  kind: string;
  opened: boolean;
  setOpened: (open: boolean) => void;
  children: ReactNode;
};

/** The editor's immediate settings for one block. */
export function GadgetToolbar({
  kind,
  opened,
  setOpened,
  children,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const label = i18n._(GadgetViews.get(kind)?.editLabel ?? msg`Edit block`);
  const button = useRef<HTMLButtonElement>(null);
  // Their content arrives after they open, so it cannot be what decides where.
  const side = useRoomierSide({ target: button, isOpen: opened });
  return (
    <div className={css.toolbar} data-gadget-toolbar="">
      <Popover
        opened={opened}
        onChange={setOpened}
        position={`${side}-end`}
        width={340}
        shadow="md"
        returnFocus
        transitionProps={POPOVER_TRANSITION}
        // Limits the settings to the room the window has for them.
        middlewares={{ flip: true, shift: true, size: { padding: 16 } }}
      >
        <Popover.Target>
          <Button
            ref={button}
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
        <Popover.Dropdown className={css.gadgetToolbarSettings}>
          {children}
        </Popover.Dropdown>
      </Popover>
    </div>
  );
}
