import { useLingui } from "@lingui/react/macro";
import { SegmentedControl, Text } from "@mantine/core";
import css from "./PageSetupTypography.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

/** Selects the heading font of the current data page. */
export function PageSetupTypography({
  typography,
  onChange,
}: {
  typography: DataPageDocument.Style["typography"];
  onChange: (value: string) => void;
}): ReactNode {
  const { t } = useLingui();
  return (
    <div className={css.pageSetupTypographyRow}>
      <Text size="sm">{t`Headings`}</Text>
      <SegmentedControl
        size="xs"
        aria-label={t`Headings`}
        value={typography}
        onChange={(value) => {
          return onChange(value);
        }}
        data={[
          { value: "system", label: t`Sans` },
          {
            value: "serif",
            label: (
              <span className={css.pageSetupTypographySerif}>{t`Serif`}</span>
            ),
          },
          {
            value: "mono",
            label: (
              <span className={css.pageSetupTypographyMono}>{t`Mono`}</span>
            ),
          },
        ]}
      />
    </div>
  );
}
