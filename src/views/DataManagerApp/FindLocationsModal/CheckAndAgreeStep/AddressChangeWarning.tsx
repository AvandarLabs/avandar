import { useLingui } from "@lingui/react/macro";
import { FindLocationsCallout } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsCallout";

/** Warns that saving new address settings discards the found locations. */
export function AddressChangeWarning(): JSX.Element {
  const { t } = useLingui();
  return (
    <FindLocationsCallout
      isWarning
      title={t`These settings replace the saved ones`}
      message={t`Agreeing discards the locations already found for this dataset, including any placed by hand. Finding them again uses this month's lookups.`}
    />
  );
}
