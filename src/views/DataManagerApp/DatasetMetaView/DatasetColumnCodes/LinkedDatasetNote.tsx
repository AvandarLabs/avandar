import { Link } from "@avandar/ui";
import { Trans } from "@lingui/react/macro";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { ReactNode } from "react";

type Props = {
  datasetId: string;
  datasetName: string;
};

/** A linked dataset that reads this one, linked by name. */
export function LinkedDatasetNote({
  datasetId,
  datasetName,
}: Readonly<Props>): ReactNode {
  const workspace = useCurrentWorkspace();
  const link = AppLinks.dataManagerDatasetView({
    workspaceSlug: workspace.slug,
    datasetId,
    datasetName,
  });
  const datasetLink = (
    <Link to={link.to} params={link.params} size="xs">
      {datasetName}
    </Link>
  );
  return <Trans>Linked dataset: {datasetLink}</Trans>;
}
