import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import {
  LOCATION_MATCH_NOT_FOUND,
  LOCATION_MATCH_PLACED_BY_HAND,
} from "@/clients/qetl/QueryMediator/datasetLocations/LocationLookup/LocationLookup";
import css from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSectionBody/DatasetLocationsSectionBody.module.css";
import type {
  DatasetLocationsSummary,
  LocationMatch,
} from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/createDatasetLocationsSummary/createDatasetLocationsSummary";
import type { MessageDescriptor } from "@lingui/core";
import type { ReactNode } from "react";

/** The label of each `location_match` value, in the reader's language. */
const LOCATION_MATCH_LABELS: Record<LocationMatch, MessageDescriptor> = {
  address: msg`Address`,
  street: msg`Street`,
  district: msg`District`,
  region: msg`Region`,
  [LOCATION_MATCH_PLACED_BY_HAND]: msg`Placed by hand`,
  [LOCATION_MATCH_NOT_FOUND]: msg`Not found`,
};

type Props = {
  matchCounts: DatasetLocationsSummary["matchCounts"];
};

/**
 * The match quality counts in `LocationsSectionContent`, one list item
 * per quality, such as "District 69".
 */
export function LocationMatchCountList({
  matchCounts,
}: Readonly<Props>): ReactNode {
  const { t, i18n } = useLingui();
  return matchCounts.length === 0 ? (
    <Text size="sm" c="dimmed">
      <Trans>No locations found yet.</Trans>
    </Text>
  ) : (
    <ul
      className={css.locationMatchCountList}
      aria-label={t`Match quality`}
      role="list"
    >
      {matchCounts.map(({ match, count }) => {
        return (
          <li key={match}>
            <Text component="span" size="sm" c="dimmed">
              {i18n._(LOCATION_MATCH_LABELS[match])}
            </Text>{" "}
            <Text component="span" size="sm" fw={600}>
              {i18n.number(count)}
            </Text>
          </li>
        );
      })}
    </ul>
  );
}
