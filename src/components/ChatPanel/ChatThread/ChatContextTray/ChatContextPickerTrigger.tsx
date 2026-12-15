import { Tooltip } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Combobox, VisuallyHidden } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useId } from "react";
import { MAX_ATTACHED_GADGETS } from "$/agent/mentions/AgentGadgetContext";
import css from "./ChatContextTray.module.css";
import type { ComboboxStore } from "@mantine/core";
import type { MouseEvent, ReactNode, RefObject } from "react";

type TriggerProps = {
  combobox: ComboboxStore;

  /** The id of the list of choices, which the button controls. */
  listId: string;
  isTrayFull: boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
};

function _onTriggerClick({
  event,
  isTrayFull,
  combobox,
}: {
  event: MouseEvent<HTMLButtonElement>;
  isTrayFull: boolean;
  combobox: ComboboxStore;
}): void {
  if (isTrayFull) {
    event.preventDefault();
    return;
  }
  combobox.toggleDropdown();
}

/**
 * The "Add context" button. At the tray's limit it stays focusable but
 * marked disabled, so the tooltip and the screen reader can give the reason.
 * The tooltip sits on a wrapper, since the button's own handlers belong to
 * the combobox.
 */
export function ChatContextPickerTrigger(props: TriggerProps): ReactNode {
  const { combobox, listId, isTrayFull, triggerRef } = props;
  const { t } = useLingui();
  const reasonId = useId();
  const reason = t`You can attach up to ${MAX_ATTACHED_GADGETS} items.`;
  return (
    <Tooltip label={reason} disabled={!isTrayFull}>
      <span>
        {/* Without keyboard handling here, the arrows cannot open a full
            tray's list. The search box handles the keys once it is open. */}
        <Combobox.Target
          withAriaAttributes={false}
          withKeyboardNavigation={!isTrayFull}
        >
          <Button
            ref={triggerRef}
            variant="subtle"
            color="neutral"
            size="compact-xs"
            className={css.trigger}
            leftSection={<IconPlus size={12} aria-hidden />}
            aria-haspopup="listbox"
            aria-expanded={combobox.dropdownOpened}
            aria-controls={combobox.dropdownOpened ? listId : undefined}
            aria-disabled={isTrayFull || undefined}
            data-disabled={isTrayFull || undefined}
            aria-describedby={isTrayFull ? reasonId : undefined}
            onClick={(event) => {
              _onTriggerClick({ event, isTrayFull, combobox });
            }}
          >
            <Trans>Add context</Trans>
          </Button>
        </Combobox.Target>
        {isTrayFull ? (
          <VisuallyHidden id={reasonId}>{reason}</VisuallyHidden>
        ) : null}
      </span>
    </Tooltip>
  );
}
