import { Select } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { useMemo } from "react";
import { buildCountryOptions } from "@/views/DataManagerApp/FindLocationsModal/countryOptions/countryOptions";

type Props = Readonly<{
  countryCode: string | undefined;
  onCountryChange: (countryCode: string) => void;
}>;

/** The country every address is in. */
export function CountryField(props: Props): JSX.Element {
  const { t, i18n } = useLingui();
  const countryOptions = useMemo(() => {
    return buildCountryOptions(i18n.locale);
  }, [i18n.locale]);
  return (
    <Select
      label={t`Country`}
      description={t`Only places in this country are matched.`}
      placeholder={t`Choose a country`}
      data={countryOptions}
      value={props.countryCode ?? null}
      searchable
      allowDeselect={false}
      onChange={(countryCode) => {
        if (countryCode !== null) {
          props.onCountryChange(countryCode);
        }
      }}
    />
  );
}
