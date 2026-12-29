import { Trans } from "@lingui/react/macro";
import { Button, Modal, Stack, Text } from "@mantine/core";
import css from "@/components/Nux/NuxCompletionModal/NuxCompletionModal.module.css";
import { NuxCompletionSeal } from "@/components/Nux/NuxCompletionModal/NuxCompletionSeal";
import { MODAL_ABOVE_NUX_TOUR_Z_INDEX } from "@/config/Theme";
import type { ReactNode } from "react";

type Props = {
  isOpen: boolean;
  onClose: () => void;
};

/**
 * The first-dashboard tutorial's finale: shown after a successful publish
 * that completes the last milestone.
 */
export function NuxCompletionModal({
  isOpen,
  onClose,
}: Readonly<Props>): ReactNode {
  return (
    <Modal
      opened={isOpen}
      onClose={onClose}
      centered
      size="sm"
      withCloseButton={false}
      zIndex={MODAL_ABOVE_NUX_TOUR_Z_INDEX}
      classNames={{
        header: css.nuxCompletionModalHeader,
        title: css.nuxCompletionModalTitle,
      }}
      title={<Trans>Congratulations</Trans>}
    >
      <Stack align="center" gap="lg" pt="xs">
        <NuxCompletionSeal />
        <Text size="sm" ta="center" className={css.nuxCompletionModalBody}>
          <Trans>
            You shared your first dashboard with your workspace. Anyone there
            can open it whenever they need it.
          </Trans>
        </Text>
        <Button onClick={onClose} fullWidth>
          <Trans>Continue</Trans>
        </Button>
      </Stack>
    </Modal>
  );
}
