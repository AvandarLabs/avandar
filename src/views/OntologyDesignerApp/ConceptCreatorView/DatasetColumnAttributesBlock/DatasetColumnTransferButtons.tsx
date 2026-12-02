import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Stack } from "@mantine/core";
import { IconArrowLeft, IconArrowRight } from "@tabler/icons-react";

type Props = {
  canAdd: boolean;
  canRemove: boolean;
  onAdd: () => void;
  onRemove: () => void;
};

/**
 * Add and remove arrow buttons between the column lists in
 * `DatasetColumnTransferPanel`.
 */
export function DatasetColumnTransferButtons({
  canAdd,
  canRemove,
  onAdd,
  onRemove,
}: Readonly<Props>): JSX.Element {
  const { t } = useLingui();

  return (
    <Stack gap="xxxs" pt="lg">
      <ActionIcon
        variant="subtle"
        color="neutral"
        aria-label={t`Add column as a field`}
        disabled={!canAdd}
        onClick={onAdd}
      >
        <IconArrowRight size={24} />
      </ActionIcon>
      <ActionIcon
        variant="subtle"
        color="neutral"
        aria-label={t`Remove field`}
        disabled={!canRemove}
        onClick={onRemove}
      >
        <IconArrowLeft size={24} />
      </ActionIcon>
    </Stack>
  );
}
