import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Switch, Text } from "@mantine/core";
import { IconPhoto, IconSignature, IconTextCaption } from "@tabler/icons-react";
import { isHeaderPartOn } from "./HeaderPartHelpers/HeaderPartHelpers";
import css from "./PageSetupHeaderParts.module.css";
import { PageSetupTitleSwitch } from "./PageSetupTitleSwitch";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { HeaderPart } from "./HeaderPartHelpers/HeaderPartHelpers";
import type { RefObject, ReactNode } from "react";

type Props = {
  header: DataPageDocument.Header;
  showTitle: boolean;
  coverSwitch: RefObject<HTMLInputElement | null>;
  onPart: (part: HeaderPart, isOn: boolean) => void;
  onTitle: (isOn: boolean, wasFocused: boolean) => void;
};

const PARTS = [
  { value: "cover" as const, label: msg`Cover picture`, Icon: IconPhoto },
  { value: "logo" as const, label: msg`Logo`, Icon: IconPhoto },
  { value: "subtitle" as const, label: msg`Subtitle`, Icon: IconTextCaption },
  {
    value: "byline" as const,
    label: msg`Author and date`,
    Icon: IconSignature,
  },
];

/** Toggles the optional fields above the page content. */
export function PageSetupHeaderParts({
  header,
  showTitle,
  coverSwitch,
  onPart,
  onTitle,
}: Props): ReactNode {
  const { t, i18n } = useLingui();
  return (
    <>
      <Text
        className={css.pageSetupHeaderPartsHeading}
      >{t`Above the text`}</Text>
      {showTitle ? (
        <PageSetupTitleSwitch checked={!header.hideTitle} onTitle={onTitle} />
      ) : null}
      {PARTS.map(({ value, label, Icon }) => {
        return (
          <Switch
            key={value}
            ref={value === "cover" ? coverSwitch : undefined}
            className={css.pageSetupHeaderPartsSwitch}
            color="neutral.6"
            label={
              <>
                <Icon size={16} aria-hidden /> {i18n._(label)}
              </>
            }
            checked={isHeaderPartOn(header, value)}
            onChange={(event) => {
              return onPart(value, event.currentTarget.checked);
            }}
          />
        );
      })}
      <Text
        className={css.pageSetupHeaderPartsHint}
      >{t`Readers only see the parts you fill in.`}</Text>
    </>
  );
}
