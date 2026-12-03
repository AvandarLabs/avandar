import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { match } from "ts-pattern";
import { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { ReactNode } from "react";

type Props = {
  companion: DataCatalogListing.ResolvedCompanion;
};

/** Why a companion is recommended, in the user's words. */
export function CompanionReason({ companion }: Props): ReactNode {
  const { t } = useLingui();
  const reason = match(companion.kind)
    .with("lookup", () => {
      const columnList = DataCatalogListing.toCompanionCodeColumns(
        companion.joinOn,
      ).join(", ");
      return t`Names the codes in ${columnList}`;
    })
    .exhaustive();
  return (
    <Text size="xs" c="dimmed">
      {reason}
    </Text>
  );
}
