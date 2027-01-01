import { useLingui } from "@lingui/react/macro";
import { Radio, Tooltip } from "@mantine/core";
import css from "./PageSetupColors.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

/** Selects the theme of the current data page. */
export function PageSetupColors({
  theme,
  onChange,
}: {
  theme: DataPageDocument.Style["theme"];
  onChange: (value: string) => void;
}): ReactNode {
  const { t } = useLingui();
  const themes = [
    { value: "default", label: t`Default` },
    { value: "ocean", label: t`Ocean` },
    { value: "forest", label: t`Forest` },
    { value: "rose", label: t`Rose` },
    { value: "amber", label: t`Amber` },
    { value: "graphite", label: t`Graphite` },
  ];
  return (
    <div className={css.pageSetupColorsRow}>
      <Radio.Group
        label={t`Colors`}
        className={css.pageSetupColorsGroup}
        value={theme}
        onChange={(value) => {
          return onChange(value);
        }}
      >
        {themes.map(({ value, label }) => {
          return (
            <Tooltip key={value} label={label}>
              <Radio.Card
                value={value}
                aria-label={label}
                data-theme={value}
                className={css.pageSetupColorsSwatch}
              >
                <span />
              </Radio.Card>
            </Tooltip>
          );
        })}
      </Radio.Group>
    </div>
  );
}
