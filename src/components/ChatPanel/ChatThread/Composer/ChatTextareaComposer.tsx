import { ComposerPrimitive } from "@assistant-ui/react";
import { useLingui } from "@lingui/react/macro";
import { ActionIcon } from "@mantine/core";
import { IconArrowUp } from "@tabler/icons-react";
import { clsx } from "clsx";
import { OfflineModeControl } from "@/components/ChatPanel/OfflineModeControl/OfflineModeControl";
import css from "./Composer.module.css";
import type { RefObject } from "react";

type Props = {
  composerInputRef: RefObject<HTMLTextAreaElement | null>;
  placeholder: string;
  disabled: boolean;
};

/** Textarea-based composer used for case-design and non-agent chat sessions. */
export function ChatTextareaComposer({
  composerInputRef,
  placeholder,
  disabled,
}: Readonly<Props>): React.ReactNode {
  const { t } = useLingui();
  return (
    <ComposerPrimitive.Root
      className={clsx(css.composer, disabled && css.composerDisabled)}
    >
      <ComposerPrimitive.Input
        ref={composerInputRef}
        className={css.composerInput}
        placeholder={placeholder}
        rows={1}
        autoFocus={false}
        disabled={disabled}
        unstable_focusOnRunStart={false}
        unstable_focusOnScrollToBottom={false}
        unstable_focusOnThreadSwitched={false}
      />
      <div className={css.composerActions}>
        <OfflineModeControl disabled={disabled} />
        <ComposerPrimitive.Send asChild>
          <ActionIcon
            variant="filled"
            color="primary"
            size="md"
            aria-label={t`Send message`}
            disabled={disabled}
            className={css.composerSend}
          >
            <IconArrowUp size={16} stroke={2.25} />
          </ActionIcon>
        </ComposerPrimitive.Send>
      </div>
    </ComposerPrimitive.Root>
  );
}
