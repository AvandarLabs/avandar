import { Trans } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import css from "./CaseTypeDraftCard.module.css";

type Props = {
  isCreating: boolean;
  canCreate: boolean;
  onCreate?: () => void;
  onDismiss: () => void;
};

/** Action footer for dismissing or confirming a proposed case type draft. */
export function CaseTypeDraftCardFooter({
  isCreating,
  canCreate,
  onCreate,
  onDismiss,
}: Readonly<Props>): React.ReactNode {
  return (
    <Group justify="flex-end" gap="xs" className={css.draftCardActions}>
      <Button
        variant="subtle"
        color="neutral"
        size="xs"
        disabled={isCreating}
        onClick={onDismiss}
      >
        <Trans>Discard</Trans>
      </Button>
      {onCreate ? (
        <Button
          size="xs"
          loading={isCreating}
          disabled={!canCreate}
          onClick={onCreate}
        >
          <Trans>Create case type</Trans>
        </Button>
      ) : null}
    </Group>
  );
}
