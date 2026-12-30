import { Trans } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";

type Props = {
  canShare: boolean;
  onRefuseClick: () => void;
  onShareClick: () => void;
};

/** The two answers of `ColumnSharingPrompt`. */
export function ColumnSharingActions({
  canShare,
  onRefuseClick,
  onShareClick,
}: Readonly<Props>): React.ReactNode {
  return (
    <Group justify="flex-end" gap="xs">
      <Button variant="subtle" color="neutral" onClick={onRefuseClick}>
        <Trans>Don't share</Trans>
      </Button>
      <Button disabled={!canShare} onClick={onShareClick} data-autofocus>
        <Trans>Share</Trans>
      </Button>
    </Group>
  );
}
