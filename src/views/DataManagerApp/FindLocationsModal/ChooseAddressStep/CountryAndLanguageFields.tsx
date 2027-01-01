import { Select } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Group } from "@mantine/core";
import { useMemo } from "react";
import { buildCountryOptions } from "@/views/DataManagerApp/FindLocationsModal/countryOptions/countryOptions";
import { buildLanguageOptions } from "@/views/DataManagerApp/FindLocationsModal/languageOptions/languageOptions";

type Props = Readonly<{
  countryCode: string | undefined;
  language: string;
  onCountryChange: (countryCode: string) => void;
  onLanguageChange: (language: string) => void;
}>;

function CountryField(
  props: Pick<Props, "countryCode" | "onCountryChange">,
): JSX.Element {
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

function LanguageField(
  props: Pick<Props, "language" | "onLanguageChange">,
): JSX.Element {
  const { t } = useLingui();
  const languageOptions = useMemo(() => {
    return buildLanguageOptions();
  }, []);
  return (
    <Select
      label={t`Language`}
      description={t`Place names come back in this language.`}
      data={languageOptions}
      value={props.language}
      allowDeselect={false}
      onChange={(language) => {
        if (language !== null) {
          props.onLanguageChange(language);
        }
      }}
    />
  );
}

/**
 * The country every address is in, and the language place names are matched
 * and returned in. Country names follow the app's language.
 */
export function CountryAndLanguageFields(props: Props): JSX.Element {
  return (
    <Group grow align="flex-start">
      <CountryField
        countryCode={props.countryCode}
        onCountryChange={props.onCountryChange}
      />
      <LanguageField
        language={props.language}
        onLanguageChange={props.onLanguageChange}
      />
    </Group>
  );
}
