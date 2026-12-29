import { Trans } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { StatusSetEditor } from "@/components/caseStatuses/StatusSetEditor/StatusSetEditor";
import { CaseTypeDraftStatusList } from "./CaseTypeDraftStatusList";
import type { CaseTypeDraftEditor } from "./useCaseTypeDraftEditor/useCaseTypeDraftEditor";

type Props = {
  editor: CaseTypeDraftEditor;
};

/**
 * The statuses the new case type starts with. The proposal shows as a
 * read-only list, each badge above what it means, until the user chooses to
 * edit it; then the status set editor takes its place.
 */
export function CaseTypeDraftStatusSection({
  editor,
}: Readonly<Props>): React.ReactNode {
  const [isEditing, setIsEditing] = useState(false);

  return (
    <Stack gap={4}>
      <Group justify="space-between" wrap="nowrap">
        <Text size="xs" fw={600} c="dimmed" tt="uppercase">
          <Trans>Statuses</Trans>
        </Text>
        {isEditing ? null : (
          <Button
            size="compact-xs"
            variant="subtle"
            onClick={() => {
              setIsEditing(true);
            }}
          >
            <Trans>Edit statuses</Trans>
          </Button>
        )}
      </Group>
      {isEditing ? (
        <StatusSetEditor
          value={editor.statusSet}
          onChange={editor.setStatusSet}
        />
      ) : (
        <CaseTypeDraftStatusList statusSet={editor.statusSet} />
      )}
    </Stack>
  );
}
