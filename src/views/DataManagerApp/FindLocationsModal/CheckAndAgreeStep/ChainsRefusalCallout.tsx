import { useLingui } from "@lingui/react/macro";
import { MAX_CHAINS_PER_JOB } from "$/utils/geocoding/geocoding.constants";
import { FindLocationsCallout } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsCallout";
import type { GeocodeChainsRefusal } from "$/utils/geocoding/getRefusalFromGeocodeChains/getRefusalFromGeocodeChains";

type Props = Readonly<{ refusal: GeocodeChainsRefusal }>;

/**
 * Says why the selection cannot be sent and what to change. It never quotes
 * the address at fault.
 */
export function ChainsRefusalCallout({ refusal }: Props): JSX.Element {
  const { t, i18n } = useLingui();
  const maxAddressCount = i18n.number(MAX_CHAINS_PER_JOB);
  const messages: Record<GeocodeChainsRefusal, string> = {
    chains_invalid: t`At least one address is too long or has characters that cannot be sent. Go back and choose fewer columns, or correct the dataset first.`,
    too_many_addresses: t`One run looks up at most ${maxAddressCount} addresses. Go back and choose columns that make fewer distinct addresses.`,
  };
  return (
    <FindLocationsCallout
      title={t`These addresses cannot be sent`}
      message={messages[refusal]}
    />
  );
}
