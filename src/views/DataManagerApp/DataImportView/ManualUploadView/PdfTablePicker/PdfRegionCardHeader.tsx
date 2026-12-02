import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Group, TextInput } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import css from "./PdfRegionCard.module.css";
import type { ReactNode } from "react";

type Props = {
  label: string;
  onRename: (label: string) => void;
  onRemove: () => void;
};

/** Region name input and remove button at the top of a PdfRegionCard. */
export function PdfRegionCardHeader({
  label,
  onRename,
  onRemove,
}: Props): ReactNode {
  const { t } = useLingui();

  return (
    <Group justify="space-between" wrap="nowrap">
      <TextInput
        size="xs"
        aria-label={t`Name of ${label}`}
        value={label}
        onChange={(event) => {
          onRename(event.currentTarget.value);
        }}
        className={css.nameInput}
      />
      <ActionIcon
        variant="subtle"
        color="red"
        aria-label={t`Remove ${label}`}
        onClick={(event) => {
          // Stop click propagation so removing does not re-select this card.
          event.stopPropagation();
          onRemove();
        }}
      >
        <IconTrash size={16} />
      </ActionIcon>
    </Group>
  );
}
