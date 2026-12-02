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
export function PdfRegionCardHeader(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <Group justify="space-between" wrap="nowrap">
      <TextInput
        size="xs"
        aria-label={t`Name of ${props.label}`}
        value={props.label}
        onChange={(event) => {
          props.onRename(event.currentTarget.value);
        }}
        className={css.nameInput}
      />
      <ActionIcon
        variant="subtle"
        color="red"
        aria-label={t`Remove ${props.label}`}
        onClick={(event) => {
          // Stop click propagation so removing does not re-select this card.
          event.stopPropagation();
          props.onRemove();
        }}
      >
        <IconTrash size={16} />
      </ActionIcon>
    </Group>
  );
}
