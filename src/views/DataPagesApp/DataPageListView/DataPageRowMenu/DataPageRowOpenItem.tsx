import { Trans } from "@lingui/react/macro";
import { Menu } from "@mantine/core";
import { Link } from "@tanstack/react-router";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

type Props = { workspaceSlug: string; dataPageId: DataPage.Id };

/** Links to the reader from the row action menu. */
export function DataPageRowOpenItem({
  workspaceSlug,
  dataPageId,
}: Readonly<Props>): ReactNode {
  return (
    <Menu.Item
      renderRoot={(linkProps) => {
        return (
          <Link
            {...linkProps}
            to="/$workspaceSlug/dashboards/preview/$dataPageId"
            params={{ workspaceSlug, dataPageId }}
          />
        );
      }}
    >
      <Trans>Open</Trans>
    </Menu.Item>
  );
}
