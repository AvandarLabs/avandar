import { Trans } from "@lingui/react/macro";
import { Badge, Group, Stack, Text, Title } from "@mantine/core";
import { avaDataTypeLabel } from "$/copy/avaDataTypeLabel";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { ReactNode } from "react";

type Props = {
  id: string;
  column: CrosswalkDraft.Column;
};

/** Heading displaying the selected column's name, data type, and badge. */
export function MappingPaneHeading(props: Readonly<Props>): ReactNode {
  const { column } = props;
  return (
    <Stack gap={2}>
      <Title order={3} size="h5" id={props.id}>
        {column.name}
      </Title>
      <Group gap="xs">
        <Text size="xs" c="dimmed">
          {avaDataTypeLabel(column.dataType)}
        </Text>
        {column.entryId ? (
          <Badge size="xs" variant="light" color="neutral">
            <Trans>Code list</Trans>
          </Badge>
        ) : null}
      </Group>
    </Stack>
  );
}
