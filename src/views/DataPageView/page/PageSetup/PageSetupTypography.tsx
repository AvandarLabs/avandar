import { useLingui } from "@lingui/react/macro";
import { SegmentedControl, Text } from "@mantine/core";
import css from "./PageSetup.module.css";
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
    <div className={css.look}>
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
            label: <span className={css.serif}>{t`Serif`}</span>,
          },
          {
            value: "mono",
            label: <span className={css.mono}>{t`Mono`}</span>,
          },
        ]}
      />
    </div>
  );
}
