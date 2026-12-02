import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Tooltip } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import css from "@/views/OntologyDesignerApp/CaseTypeHome/CaseTypeHome.module.css";
import type { ReactNode } from "react";

type Props = {
  caseTypeName: string;
  onDelete: () => void;
};

/** Delete action overlaid on `CaseTypeCard` as a sibling of the open button. */
export function CaseTypeCardDeleteButton({
  caseTypeName,
  onDelete,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <Tooltip label={t`Delete case type`} position="left">
      <ActionIcon
        className={css.cardDeleteButton}
        variant="subtle"
        color="danger"
        aria-label={t`Delete ${caseTypeName}`}
        onClick={onDelete}
      >
        <IconTrash size={18} stroke={1.5} />
      </ActionIcon>
    </Tooltip>
  );
}
