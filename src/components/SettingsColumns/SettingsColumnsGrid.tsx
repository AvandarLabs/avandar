import { Fieldset } from "@mantine/core";
import { clsx } from "clsx";
import css from "@/components/SettingsColumns/SettingsColumns.module.css";
import type { SettingsColumnGroup } from "@/components/SettingsColumns/SettingsColumns";
import type { CSSProperties, ReactNode } from "react";

type Props = {
  groups: readonly SettingsColumnGroup[];
  minColumnWidth?: number;
  className?: string;
};

/** Multi-column reflowing grid layout for `SettingsColumns`. */
export function SettingsColumnsGrid({
  groups,
  minColumnWidth,
  className,
}: Readonly<Props>): ReactNode {
  // Left undefined so the grid falls through to the theme's floor; only a
  // caller that wants a different one writes the property.
  const gridStyle: CSSProperties | undefined =
    minColumnWidth === undefined
      ? undefined
      : { ["--settings-columns-min-width" as string]: `${minColumnWidth}px` };

  return (
    <div
      className={clsx(css.settingsColumnsGrid, className)}
      style={gridStyle}
    >
      {groups.map((group) => {
        return (
          <div
            key={group.id}
            className={css.settingsColumnsColumn}
            style={
              group.span !== undefined && group.span > 1
                ? { gridColumn: `span ${group.span}` }
                : undefined
            }
          >
            <Fieldset
              variant="unstyled"
              legend={group.title}
              classNames={{
                root: css.columnFieldset,
                legend: css.columnLegend,
              }}
            >
              {group.content}
            </Fieldset>
          </div>
        );
      })}
    </div>
  );
}
