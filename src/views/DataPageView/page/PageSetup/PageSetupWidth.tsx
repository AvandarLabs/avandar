import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Radio, Text } from "@mantine/core";
import {
  IconColumns,
  IconLayoutAlignCenter,
  IconLayoutNavbar,
} from "@tabler/icons-react";
import css from "./PageSetupWidth.module.css";
import { PageSetupWidthRow } from "./PageSetupWidthRow";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

const WIDTHS = [
  {
    value: "narrow",
    label: msg`Narrow`,
    note: msg`For reading`,
    Icon: IconLayoutAlignCenter,
  },
  {
    value: "standard",
    label: msg`Standard`,
    note: msg`Words and data`,
    Icon: IconColumns,
  },
  {
    value: "full",
    label: msg`Full window`,
    note: msg`Fills the window`,
    Icon: IconLayoutNavbar,
  },
];

/** Sets the width of the current data page. */
export function PageSetupWidth({
  width,
  onChange,
}: {
  width: DataPageDocument.Style["width"];
  onChange: (value: string) => void;
}): ReactNode {
  const { t, i18n } = useLingui();
  return (
    <>
      <Radio.Group
        label={t`Page width`}
        classNames={{ label: css.pageSetupWidthHeading }}
        value={width}
        onChange={(value) => {
          return onChange(value);
        }}
      >
        {WIDTHS.map(({ value, label, note, Icon }) => {
          return (
            <PageSetupWidthRow
              key={value}
              option={{ value, label: i18n._(label), note: i18n._(note), Icon }}
              selected={width === value}
            />
          );
        })}
      </Radio.Group>
      <Text
        className={css.pageSetupWidthPhoneNote}
      >{t`On a phone every page fills the screen.`}</Text>
    </>
  );
}
