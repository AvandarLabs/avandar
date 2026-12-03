import { ActionIcon } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Group, Stack, Text, Title } from "@mantine/core";
import { IconArrowsMaximize } from "@tabler/icons-react";
import { buildOrganizationLine } from "@/views/DataManagerApp/DataImportView/DataCatalogView/buildOrganizationLine/buildOrganizationLine";
import { getCatalogListingUpdatedDate } from "@/views/DataManagerApp/DataImportView/DataCatalogView/catalogListingFilters/catalogListingFilters";
import { DataCatalogListingDetailBackButton } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetailBackButton";
import { DataCatalogListingDetailNotices } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetailNotices";
import { formatCatalogListingDate } from "@/views/DataManagerApp/DataImportView/DataCatalogView/formatCatalogListingDate";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { ReactNode } from "react";

type Props = {
  listing: DataCatalogListing.T;
  isExpanded: boolean;
  onBack: () => void;
  onExpand?: () => void;
};

/** Back button, title, summary facts, expand button, and status notices. */
export function DataCatalogListingDetailHeader(props: Props): ReactNode {
  const { listing, isExpanded, onBack, onExpand } = props;
  const { t } = useLingui();
  const updatedDate = getCatalogListingUpdatedDate(listing);
  const summaryFacts = [
    buildOrganizationLine(listing),
    updatedDate
      ? t`Updated ${formatCatalogListingDate(updatedDate)}`
      : undefined,
  ].filter(Boolean);

  return (
    <>
      <DataCatalogListingDetailBackButton onBack={onBack} />
      <Group gap="sm" align="flex-start" wrap="nowrap">
        <Stack gap={4} flex={1} miw={0}>
          {isExpanded ? null : (
            <Title order={3} size="h4" lineClamp={3}>
              {listing.displayName}
            </Title>
          )}
          <Text size="sm" c="dimmed">
            {summaryFacts.join(" · ")}
          </Text>
        </Stack>
        {onExpand && !isExpanded ? (
          <ActionIcon
            variant="subtle"
            color="neutral"
            tooltip={t`Open in full screen`}
            aria-label={t`Open in full screen`}
            onClick={onExpand}
          >
            <IconArrowsMaximize size={16} aria-hidden />
          </ActionIcon>
        ) : null}
      </Group>
      <DataCatalogListingDetailNotices listing={listing} />
    </>
  );
}
