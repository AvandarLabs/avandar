import { useLingui } from "@lingui/react/macro";
import { Divider, Text } from "@mantine/core";
import { PageSetupColors } from "./PageSetupColors";
import { PageSetupHeaderParts } from "./PageSetupHeaderParts";
import css from "./PageSetupPanel.module.css";
import { PageSetupTypography } from "./PageSetupTypography";
import { PageSetupWidth } from "./PageSetupWidth";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { HeaderPart } from "./HeaderPartHelpers/HeaderPartHelpers";
import type { ReactNode, RefObject } from "react";

type Props = {
  header: DataPageDocument.Header;
  style: DataPageDocument.Style;
  showTitle: boolean;
  coverSwitch: RefObject<HTMLInputElement | null>;
  onPart: (part: HeaderPart, isOn: boolean) => void;
  onTitle: (isOn: boolean, wasFocused: boolean) => void;
  onStyle: (key: keyof DataPageDocument.Style, value: string) => void;
};

/** Controls page width, header parts and appearance. */
export function PageSetupPanel({
  style,
  onStyle,
  ...headerControls
}: Props): ReactNode {
  const { t } = useLingui();
  return (
    <div className={css.pageSetupPanel}>
      <PageSetupWidth
        width={style.width}
        onChange={(value) => {
          onStyle("width", value);
        }}
      />
      <Divider my="sm" />
      <PageSetupHeaderParts {...headerControls} />
      <Divider my="sm" />
      <Text className={css.pageSetupPanelHeading}>{t`Look`}</Text>
      <PageSetupColors
        theme={style.theme}
        onChange={(value) => {
          onStyle("theme", value);
        }}
      />
      <PageSetupTypography
        typography={style.typography}
        onChange={(value) => {
          onStyle("typography", value);
        }}
      />
    </div>
  );
}
