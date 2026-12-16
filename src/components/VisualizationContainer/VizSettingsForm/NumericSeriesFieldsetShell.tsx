import { useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { SettingsColumns } from "@/components/SettingsColumns/SettingsColumns";
import { SeriesFieldsetControls } from "@/components/VisualizationContainer/VizSettingsForm/SeriesFieldsetControls";
import { SeriesList } from "@/components/VisualizationContainer/VizSettingsForm/SeriesList/SeriesList";
import type { SettingsColumnsLayout } from "@/components/SettingsColumns/SettingsColumns";
import type { ReactNode } from "react";

type Props = {
  layout: SettingsColumnsLayout;
  help: string;
  helpClassName: string | undefined;
  isAddDisabled: boolean;
  onAdd: () => void;
  children: ReactNode;
};

/** Shared `SettingsColumns` wrapper for scatter and bubble series fieldsets. */
export function NumericSeriesFieldsetShell({
  layout,
  help,
  helpClassName,
  isAddDisabled,
  onAdd,
  children,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const content = (
    <Stack gap="md">
      <SeriesFieldsetControls
        help={help}
        helpClassName={helpClassName}
        onAdd={onAdd}
        disabled={isAddDisabled}
      />
      <SeriesList layout={layout}>{children}</SeriesList>
    </Stack>
  );

  return (
    <SettingsColumns
      layout={layout}
      groups={[{ id: "series", title: t`Series`, content }]}
    />
  );
}
