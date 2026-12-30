import { Trans } from "@lingui/react/macro";
import { Button, Group, Text } from "@mantine/core";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { setTextLink } from "@/views/DataPageView/page/TextToolbar/setTextLink/setTextLink";
import { ToolbarTextButton } from "@/views/DataPageView/page/TextToolbar/ToolbarTextButton";
import type { ReactNode } from "react";

type Props = { href: string; onChange: () => void };

/** Where the link at the caret goes, and what can be done with it. */
export function LinkCard({ href, onChange }: Props): ReactNode {
  const { editor } = useDataPageEditorSession();
  return (
    <Group gap={4} wrap="nowrap" ps="xs">
      <Text size="sm" c="dimmed" truncate maw={240} dir="ltr">
        {href}
      </Text>
      <Button
        component="a"
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        variant="subtle"
        color="neutral"
        size="compact-sm"
      >
        <Trans>Open</Trans>
      </Button>
      <ToolbarTextButton onClick={onChange}>
        <Trans>Change</Trans>
      </ToolbarTextButton>
      <ToolbarTextButton
        onClick={() => {
          setTextLink(editor, undefined);
        }}
      >
        <Trans>Remove</Trans>
      </ToolbarTextButton>
    </Group>
  );
}
