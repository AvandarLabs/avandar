import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, TextInput } from "@mantine/core";
import { useEffect, useRef } from "react";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { ToolbarTextButton } from "@/views/DataPageView/page/TextToolbar/ToolbarTextButton";
import { useLinkField } from "@/views/DataPageView/page/TextToolbar/useLinkField";
import type { ReactNode } from "react";

type Props = { onDone: () => void };

/** One field for the address of the selected words' link. */
export function LinkField({ onDone }: Props): ReactNode {
  const { t } = useLingui();
  const { editor } = useDataPageEditorSession();
  const { address, error, hasLink, onType, onApply, onRemove } = useLinkField({
    editor,
    onDone,
  });
  const input = useRef<HTMLInputElement>(null);
  useEffect(function focusLinkInput() {
    input.current?.focus();
    input.current?.select();
  }, []);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onApply();
      }}
    >
      <Group gap={4} wrap="nowrap" align="flex-start">
        <TextInput
          ref={input}
          size="xs"
          w={260}
          aria-label={t`Link address`}
          placeholder={t`Paste or type a link`}
          value={address}
          error={error}
          onChange={(event) => {
            onType(event.currentTarget.value);
          }}
        />
        <Button type="submit" variant="light" size="compact-sm" h={30}>
          <Trans>Done</Trans>
        </Button>
        {hasLink ? (
          <ToolbarTextButton onClick={onRemove}>
            <Trans>Remove link</Trans>
          </ToolbarTextButton>
        ) : null}
      </Group>
    </form>
  );
}
