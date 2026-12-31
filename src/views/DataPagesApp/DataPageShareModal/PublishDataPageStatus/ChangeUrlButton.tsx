import { ActionIcon } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { IconPencil } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  onClick: () => void;
};

/** Button that switches a published URL display into vanity-slug edit mode. */
export function ChangeUrlButton({ onClick }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <ActionIcon
      tooltip={t`Change URL`}
      variant="light"
      color="neutral"
      size="lg"
      aria-label={t`Change URL`}
      onClick={onClick}
    >
      <IconPencil size={18} />
    </ActionIcon>
  );
}
