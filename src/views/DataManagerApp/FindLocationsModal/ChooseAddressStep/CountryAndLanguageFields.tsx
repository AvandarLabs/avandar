import { Group } from "@mantine/core";
import { CountryField } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/CountryField";
import { LanguageField } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/LanguageField";

type Props = Readonly<{
  countryCode: string | undefined;
  language: string;
  onCountryChange: (countryCode: string) => void;
  onLanguageChange: (language: string) => void;
}>;

/**
 * The country every address is in, and the language place names are matched
 * and returned in. Country names follow the app's language.
 */
export function CountryAndLanguageFields({
  countryCode,
  onCountryChange,
  language,
  onLanguageChange,
}: Props): JSX.Element {
  return (
    <Group grow align="flex-start">
      <CountryField
        countryCode={countryCode}
        onCountryChange={onCountryChange}
      />
      <LanguageField language={language} onLanguageChange={onLanguageChange} />
    </Group>
  );
}
