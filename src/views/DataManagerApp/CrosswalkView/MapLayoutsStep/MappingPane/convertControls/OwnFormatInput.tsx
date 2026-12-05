import { useLingui } from "@lingui/react/macro";
import { TextInput } from "@mantine/core";
import { useState } from "react";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { ReactNode } from "react";

type Props = {
  format: string;
  onChange: (convert: CrosswalkMapping.Convert | undefined) => void;
};

/**
 * A format typed by hand. It is a pattern with no meaning until it is
 * finished, so it is sent when the field is left or Enter is pressed, never
 * per keystroke.
 */
export function OwnFormatInput(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [text, setText] = useState(props.format);
  const exampleFormat = "%d.%m.%Y";
  const commit = (): void => {
    if (text.trim() !== "" && text !== props.format) {
      props.onChange({ kind: "parse_date", format: text });
    }
  };
  return (
    <TextInput
      size="xs"
      label={t`Format`}
      description={t`Use %Y for the year, %m for the month, and %d for the day, such as ${exampleFormat}.`}
      value={text}
      onChange={(event) => {
        setText(event.currentTarget.value);
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          commit();
        }
      }}
    />
  );
}
