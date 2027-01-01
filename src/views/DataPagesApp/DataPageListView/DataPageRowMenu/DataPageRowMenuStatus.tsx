import { Trans } from "@lingui/react/macro";
import { Menu } from "@mantine/core";
import type { ReactNode } from "react";

type Props = { isUnavailable: boolean; isChecking: boolean; canEdit: boolean };

/** Explains why the current page cannot be changed. */
export function DataPageRowMenuStatus({
  isUnavailable,
  isChecking,
  canEdit,
}: Readonly<Props>): ReactNode {
  return isUnavailable ? (
    <Menu.Label>
      <Trans>Needs a connection</Trans>
    </Menu.Label>
  ) : !isChecking && !canEdit ? (
    <Menu.Label>
      <Trans>You can view this page, not change it</Trans>
    </Menu.Label>
  ) : null;
}
