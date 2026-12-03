import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { useId } from "@mantine/hooks";
import { AppViewRail } from "@/components/layouts/AppView/AppViewRail/AppViewRail";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetail.module.css";
import type { Json } from "$/types/database.types";
import type { ReactNode } from "react";

/** One labelled technical metadata fact shown inside the disclosure. */
export type TechnicalFact = {
  label: string;
  value: string;
};

type Props = {
  facts: readonly TechnicalFact[];
  sourceDetails: Json | undefined;
};

/**
 * The disclosure's contents: the technical facts, then what the source says
 * that the listing shows nowhere else, as formatted JSON. Either is left out
 * when it has nothing to show.
 */
export function DataCatalogTechnicalDetailsBody({
  facts,
  sourceDetails,
}: Props): ReactNode {
  const sourceDetailsLabelId = useId();
  return (
    <Stack gap="sm">
      {facts.length > 0 ? (
        <AppViewRail.Group>
          {facts.map((fact) => {
            return (
              <AppViewRail.Fact key={fact.label} label={fact.label}>
                {fact.value}
              </AppViewRail.Fact>
            );
          })}
        </AppViewRail.Group>
      ) : null}
      {sourceDetails === undefined ? null : (
        <figure
          aria-labelledby={sourceDetailsLabelId}
          className={css.dataCatalogListingDetailSourceRecord}
        >
          <Text
            component="figcaption"
            id={sourceDetailsLabelId}
            className={css.dataCatalogListingDetailSourceRecordLabel}
          >
            <Trans>More from the source</Trans>
          </Text>
          <Text
            component="pre"
            size="xs"
            className={css.dataCatalogListingDetailRawMetadata}
          >
            {JSON.stringify(sourceDetails, undefined, 2)}
          </Text>
        </figure>
      )}
    </Stack>
  );
}
