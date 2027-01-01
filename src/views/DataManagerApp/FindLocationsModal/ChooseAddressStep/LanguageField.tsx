import { Select } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { useMemo } from "react";
import { buildLanguageOptions } from "@/views/DataManagerApp/FindLocationsModal/languageOptions/languageOptions";

type Props = Readonly<{
  language: string;
  onLanguageChange: (language: string) => void;
}>;

/** The language place names are matched and returned in. */
export function LanguageField(props: Props): JSX.Element {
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
