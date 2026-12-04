import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Modal, Select, Stack, Text } from "@mantine/core";
import { useReassignOwnerModal } from "./useReassignOwnerModal";

type Props = {
  /** The member whose resources are being reassigned. */
  fromUserId: string;
  onClose: () => void;
};

/** Picks a successor for all private resources owned by one member. */
export function ReassignOwnerModal(props: Readonly<Props>): React.ReactNode {
  const { t } = useLingui();
  const state = useReassignOwnerModal(props);

  return (
    <Modal opened onClose={props.onClose} title={t`Reassign private resources`}>
      <Stack gap="md">
        <Text size="sm" c="dimmed">
          <Trans>
            Choose who should own this member&rsquo;s private dashboards and
            datasets. You will not gain access to them.
          </Trans>
        </Text>
        <Select
          label={t`New owner`}
          data={state.ownerOptions}
          value={state.toUserId}
          onChange={state.onChangeOwner}
          disabled={state.isFetchingMembers}
          searchable
        />
        <Group justify="flex-end">
          <Button variant="default" onClick={props.onClose}>
            <Trans>Cancel</Trans>
          </Button>
          <Button
            disabled={!state.toUserId || state.isFetchingMembers}
            loading={state.isTransferring}
            onClick={state.onTransfer}
          >
            <Trans>Reassign</Trans>
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
