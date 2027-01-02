import { Trans, useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import css from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSectionBody/DatasetLocationsSectionBody.module.css";
import type { DatasetLocationsSummary } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/createDatasetLocationsSummary/createDatasetLocationsSummary";
import type { ReactNode } from "react";

type Props = {
  summary: DatasetLocationsSummary;
};

/**
 * The settings facts in `LocationsSectionContent`: which address
 * columns and country are read, and who set it up and when.
 */
export function LocationSettingsFacts({ summary }: Readonly<Props>): ReactNode {
  const { t, i18n } = useLingui();
  const setUpDate = i18n.date(summary.setUpAt, { dateStyle: "medium" });
  const setUpByName = summary.setUpByName;
  return (
    <dl className={css.locationSettingsFacts}>
      {summary.addressColumnNames.length > 0 ? (
        <>
          <Text component="dt" size="sm" c="dimmed">
            <Trans>Address columns</Trans>
          </Text>
          <Text component="dd" size="sm">
            {new Intl.ListFormat(i18n.locale, { type: "conjunction" }).format(
              summary.addressColumnNames,
            )}
          </Text>
        </>
      ) : null}
      <Text component="dt" size="sm" c="dimmed">
        <Trans>Country</Trans>
      </Text>
      <Text component="dd" size="sm">
        {summary.countryName}
      </Text>
      <Text component="dt" size="sm" c="dimmed">
        <Trans>Set up</Trans>
      </Text>
      <Text component="dd" size="sm">
        {setUpByName ? t`${setUpByName} on ${setUpDate}` : setUpDate}
      </Text>
    </dl>
  );
}
