import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import { useState } from "react";
import { toDateFormatLabel } from "@/lib/crosswalks/toDateFormatLabel/toDateFormatLabel";
import { ColumnProfileSql } from "@/lib/dataDictionaries/ColumnProfileSql/ColumnProfileSql";
import { OwnFormatInput } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/convertControls/OwnFormatInput";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { ReactNode } from "react";

/** The Select's value for typing one's own date format. */
const OWN_VALUE = "own";

/** The formats the date Select offers, the ones values are checked with. */
const DATE_FORMATS: readonly string[] = ColumnProfileSql.DATE_FORMATS;

type Props = {
  format: string;
  onChange: (convert: CrosswalkMapping.Convert | undefined) => void;
};

/** Select for preset date formats, with an input for custom formats. */
export function DateFormatControl(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [isOwnFormat, setIsOwnFormat] = useState(
    !DATE_FORMATS.includes(props.format),
  );
  return (
    <>
      <Select
        size="xs"
        label={t`Date format`}
        allowDeselect={false}
        value={isOwnFormat ? OWN_VALUE : props.format}
        data={[
          ...DATE_FORMATS.map((format) => {
            return { value: format, label: toDateFormatLabel(format) };
          }),
          { value: OWN_VALUE, label: t`Another format` },
        ]}
        onChange={(value) => {
          setIsOwnFormat(value === OWN_VALUE);
          if (value && value !== OWN_VALUE) {
            props.onChange({ kind: "parse_date", format: value });
          }
        }}
      />
      {isOwnFormat ? (
        <OwnFormatInput format={props.format} onChange={props.onChange} />
      ) : null}
    </>
  );
}
