import { Trans, useLingui } from "@lingui/react/macro";
import { ActionIcon, Group, Tooltip, VisuallyHidden } from "@mantine/core";
import { IconInfoCircle } from "@tabler/icons-react";
import { useId } from "react";
import type { ReactNode } from "react";

/** The Entry name heading, with a hover and focus note on renaming. */
export function EntryNameHeading(): ReactNode {
  const { t } = useLingui();
  const explanationId = useId();
  const explanation = t`The name this entry is shown under in the dictionary. Changing it doesn't rename any column in your data.`;
  return (
    <Group gap={4} wrap="nowrap">
      <Trans>Entry name</Trans>
      <Tooltip
        label={explanation}
        multiline
        w={260}
        events={{ hover: true, focus: true, touch: true }}
      >
        <ActionIcon
          variant="transparent"
          color="neutral"
          size="xs"
          aria-label={t`About entry names`}
          aria-describedby={explanationId}
        >
          <IconInfoCircle size={14} aria-hidden />
        </ActionIcon>
      </Tooltip>
      <VisuallyHidden id={explanationId}>{explanation}</VisuallyHidden>
    </Group>
  );
}
