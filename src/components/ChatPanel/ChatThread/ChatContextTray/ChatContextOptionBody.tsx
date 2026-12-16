import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import css from "./ChatContextTray.module.css";
import type { Icon } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  Icon: Icon;
  label: ReactNode;
  detail: string;
  isAttached: boolean;
};

/** One choice's icon, name, dimmed detail, and "Added" when attached. */
export function ChatContextOptionBody({
  Icon,
  label,
  detail,
  isAttached,
}: Props): ReactNode {
  return (
    <div className={css.option}>
      <Icon size={16} aria-hidden className={css.optionIcon} />
      <div className={css.optionText}>
        <Text component="div" size="sm" className={css.optionLabel}>
          {label}
        </Text>
        <Text size="xs" c="dimmed" className={css.optionDetail}>
          {detail}
        </Text>
      </div>
      {isAttached ? (
        <Text size="xs" c="dimmed" className={css.optionAdded}>
          <Trans>Added</Trans>
        </Text>
      ) : null}
    </div>
  );
}
