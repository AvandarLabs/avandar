import { Trans } from "@lingui/react/macro";
import {
  Popover,
  ScrollArea,
  Stack,
  Text,
  UnstyledButton,
} from "@mantine/core";
import { AvaSqlBlock } from "@/components/sql/AvaSqlBlock/AvaSqlBlock";
import css from "./GeneratedPromptBanner.module.css";
import type { ReactNode } from "react";

type Props = { rawSql: string };

/** Popover showing the generated SQL behind a natural-language prompt. */
export function GeneratedPromptSqlPopover({ rawSql }: Props): ReactNode {
  return (
    <Popover position="bottom-end" withArrow shadow="md" width={420}>
      <Popover.Target>
        <UnstyledButton c="primary.7" className={css.showSqlButton}>
          <Trans>Show SQL</Trans>
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown p="sm">
        <Stack gap="xs">
          <Text size="xs" c="neutral.6" fw={600} tt="uppercase">
            <Trans>Generated SQL</Trans>
          </Text>
          <ScrollArea.Autosize mah={280}>
            <AvaSqlBlock value={rawSql} readOnly minRows={4} />
          </ScrollArea.Autosize>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
