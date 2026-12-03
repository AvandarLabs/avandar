import { useLingui } from "@lingui/react/macro";
import { Collapse, Stack } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { DataCatalogTechnicalDetailsBody } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogTechnicalDetailsBody";
import { DataCatalogTechnicalDetailsToggle } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogTechnicalDetailsToggle";
import { formatCatalogListingDate } from "@/views/DataManagerApp/DataImportView/DataCatalogView/formatCatalogListingDate";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { TechnicalFact } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogTechnicalDetailsBody";
import type { ReactNode } from "react";

type Props = {
  listing: DataCatalogListing.T;
};

/**
 * How the catalog got the listing, behind a disclosure that starts closed:
 * the pipeline that indexed it, its last run, when it was last indexed, and
 * what its source says that no other field shows (its raw metadata when it
 * has none).
 * Reference material only an expert reads. Not rendered when the listing
 * has none of it.
 */
export function DataCatalogTechnicalDetails({ listing }: Props): ReactNode {
  const { t } = useLingui();
  const [isOpen, disclosure] = useDisclosure(false);
  const sourceDetails = listing.additionalSourceMetadata ?? listing.metadata;
  const lastIndexedDate = listing.dateOfLastSync;
  const facts = [
    { label: t`Indexed by`, value: listing.pipelineName },
    { label: t`Last run`, value: listing.pipelineRunId },
    {
      label: t`Last indexed`,
      value: lastIndexedDate
        ? formatCatalogListingDate(new Date(lastIndexedDate))
        : undefined,
    },
  ].filter((fact): fact is TechnicalFact => {
    return Boolean(fact.value);
  });
  if (facts.length === 0 && sourceDetails === undefined) {
    return null;
  }

  return (
    <Stack gap="xs" align="flex-start">
      <DataCatalogTechnicalDetailsToggle
        isOpen={isOpen}
        onToggle={disclosure.toggle}
      />
      <Collapse expanded={isOpen} w="100%">
        <DataCatalogTechnicalDetailsBody
          facts={facts}
          sourceDetails={sourceDetails}
        />
      </Collapse>
    </Stack>
  );
}
