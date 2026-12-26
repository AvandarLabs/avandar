import { ActionIcon } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { IconCheck, IconX } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  canSave: boolean;
  onSave: () => void;
  onCancel: () => void;
};

/** Save and cancel controls shown while editing a published dashboard URL. */
export function PublishedUrlEditorActions(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <>
      <ActionIcon
        tooltip={t`Save`}
        variant="light"
        color="teal"
        size="lg"
        aria-label={t`Save URL`}
        disabled={!props.canSave}
        onClick={props.onSave}
      >
        <IconCheck size={18} />
      </ActionIcon>
      <ActionIcon
        tooltip={t`Cancel`}
        variant="light"
        color="neutral"
        size="lg"
        aria-label={t`Cancel URL change`}
        onClick={props.onCancel}
      >
        <IconX size={18} />
      </ActionIcon>
    </>
  );
}
