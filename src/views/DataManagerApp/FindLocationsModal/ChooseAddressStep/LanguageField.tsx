import { Select } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { useMemo } from "react";
import { buildLanguageOptions } from "@/views/DataManagerApp/FindLocationsModal/languageOptions/languageOptionHelpers";

type Props = Readonly<{
  language: string;
  onLanguageChange: (language: string) => void;
}>;

/** The language place names are matched and returned in. */
export function LanguageField({
  language,
  onLanguageChange,
}: Props): JSX.Element {
  const { t } = useLingui();
  const languageOptions = useMemo(() => {
    return buildLanguageOptions();
  }, []);
  return (
    <Select
      label={t`Language`}
      description={t`Place names come back in this language.`}
      data={languageOptions}
      value={language}
      allowDeselect={false}
      onChange={(nextLanguage) => {
        if (nextLanguage !== null) {
          onLanguageChange(nextLanguage);
        }
      }}
    />
  );
}
