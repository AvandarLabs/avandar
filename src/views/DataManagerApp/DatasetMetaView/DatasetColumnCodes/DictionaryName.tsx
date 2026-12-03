import { Link } from "@avandar/ui";
import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { DictionaryUse } from "@/views/DataManagerApp/DatasetMetaView/DatasetColumnCodes/describeDictionaryUses/describeDictionaryUses";
import type { ReactNode } from "react";

type Props = {
  use: DictionaryUse;
};

/** A dictionary's name, linked, or "A deleted dictionary". */
export function DictionaryName({ use }: Readonly<Props>): ReactNode {
  const workspace = useCurrentWorkspace();
  if (use.dictionaryId === "") {
    return (
      <Text span size="sm">
        <Trans>A deleted dictionary</Trans>
      </Text>
    );
  }
  const link = AppLinks.dataManagerDictionaryView({
    workspaceSlug: workspace.slug,
    dictionaryId: use.dictionaryId,
    dictionaryName: use.dictionaryName,
  });
  return (
    <Link to={link.to} params={link.params} size="sm">
      {use.dictionaryName}
    </Link>
  );
}
