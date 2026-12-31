import { useLingui } from "@lingui/react/macro";
import { ActionIcon } from "@mantine/core";
import { IconX } from "@tabler/icons-react";
import css from "./ClearFilterButton.module.css";
import type { ReactNode } from "react";

/** The cross on a chip that is in use, which drops its choice. */
export function ClearFilterButton({
  label,
  isCompact,
  onClear,
}: Readonly<{
  label: string;
  isCompact: boolean;
  onClear: () => void;
}>): ReactNode {
  const { t } = useLingui();
  return (
    <ActionIcon
      variant="subtle"
      color="neutral"
      size={isCompact ? "xs" : "sm"}
      className={css.clearFilterButton}
      aria-label={t`Clear ${label}`}
      onClick={onClear}
    >
      <IconX size={14} aria-hidden />
    </ActionIcon>
  );
}
