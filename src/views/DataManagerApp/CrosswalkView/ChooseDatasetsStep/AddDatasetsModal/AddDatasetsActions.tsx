import { Plural, Trans } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  pickedCount: number;
  isAddDisabled: boolean;
  onCancel: () => void;
  onAdd: () => void;
};

/** The modal's Cancel and Add buttons, the Add one counting what it adds. */
export function AddDatasetsActions(props: Readonly<Props>): ReactNode {
  return (
    <Group justify="flex-end" gap="sm">
      <Button variant="default" onClick={props.onCancel}>
        <Trans>Cancel</Trans>
      </Button>
      <Button
        disabled={props.isAddDisabled || props.pickedCount === 0}
        onClick={props.onAdd}
      >
        <Plural
          value={props.pickedCount}
          one="Add # dataset"
          other="Add # datasets"
        />
      </Button>
    </Group>
  );
}
