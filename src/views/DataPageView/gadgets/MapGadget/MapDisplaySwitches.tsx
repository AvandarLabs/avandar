import { Trans } from "@lingui/react/macro";
import { Switch } from "@mantine/core";
import type { MapGadgetSettings as Settings } from "$/models/DataPage/gadgets/MapGadgetDescriptor/MapGadgetDescriptor";
import type { ReactNode } from "react";

/** Edits the map visibility and interaction options in MapGadgetSettings. */
export function MapDisplaySwitches({
  settings,
  onChange,
}: Readonly<{
  settings: Settings;
  onChange: (settings: Settings) => void;
}>): ReactNode {
  return (
    <>
      <Switch
        color="neutral.6"
        label={<Trans>Legend</Trans>}
        checked={settings.showLegend}
        onChange={(event) => {
          return onChange({
            ...settings,
            showLegend: event.currentTarget.checked,
          });
        }}
      />
      <Switch
        color="neutral.6"
        label={<Trans>Readers can move it</Trans>}
        checked={settings.isInteractive}
        onChange={(event) => {
          return onChange({
            ...settings,
            isInteractive: event.currentTarget.checked,
          });
        }}
      />
    </>
  );
}
