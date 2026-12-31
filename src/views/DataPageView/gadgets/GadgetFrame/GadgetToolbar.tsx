import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Button, Popover } from "@mantine/core";
import { useLayoutEffect, useRef, useState } from "react";
import { AnimationTheme } from "@/config/Theme";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import { getRoomierSide } from "@/views/DataPageView/page/filters/getRoomierSide/getRoomierSide";
import css from "./GadgetToolbar.module.css";
import type { KeyboardEvent, ReactNode, RefObject } from "react";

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

/**
 * Where the settings open: above or below their button, whichever has more of
 * the window. Their content arrives after they open, so it cannot be what
 * decides.
 */
function _useRoomierSide(
  button: RefObject<HTMLButtonElement | null>,
  opened: boolean,
): "bottom-end" | "top-end" {
  const [side, setSide] = useState<"bottom-end" | "top-end">("bottom-end");
  useLayoutEffect(() => {
    if (opened && button.current) {
      setSide(`${getRoomierSide(button.current)}-end`);
    }
  }, [button, opened]);
  return side;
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
  const { i18n } = useLingui();
  const label = i18n._(GadgetViews.get(kind)?.editLabel ?? msg`Edit block`);
  const button = useRef<HTMLButtonElement>(null);
  const position = _useRoomierSide(button, opened);
  return (
    <div className={css.toolbar} data-gadget-toolbar="">
      <Popover
        opened={opened}
        onChange={setOpened}
        position={position}
        width={340}
        shadow="md"
        returnFocus
        // It only fades: moving into place would leave a transform behind,
        // which keeps a list opened from in here inside this box.
        transitionProps={{
          ...AnimationTheme.mantine.popover,
          transition: "fade",
        }}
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
        <Popover.Dropdown className={css.settings}>
          {children}
        </Popover.Dropdown>
      </Popover>
    </div>
  );
}
