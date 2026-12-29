import { Plural, Trans } from "@lingui/react/macro";
import { Button, Group, Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  pairCount: number;
  onClose: () => void;
  onConfirmAdd: () => void;
};

/** Found-count status and submit controls rendered inside `PastePairsModal`. */
export function PastePairsFooter(props: Readonly<Props>): ReactNode {
  return (
    <Group justify="space-between">
      <Text size="sm" c="dimmed">
        <Plural
          value={props.pairCount}
          one="# value found"
          other="# values found"
        />
      </Text>
      <Group gap="sm">
        <Button variant="default" onClick={props.onClose}>
          <Trans>Cancel</Trans>
        </Button>
        <Button disabled={props.pairCount === 0} onClick={props.onConfirmAdd}>
          <Plural
            value={props.pairCount}
            one="Add # value"
            other="Add # values"
          />
        </Button>
      </Group>
    </Group>
  );
}
