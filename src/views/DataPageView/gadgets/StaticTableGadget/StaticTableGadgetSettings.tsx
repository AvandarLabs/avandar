import { Trans } from "@lingui/react/macro";
import { Stack, Switch } from "@mantine/core";
import { useContext } from "react";
import { GadgetSettingsContext } from "../GadgetSettingsContext";
import type { StaticTableGadgetSettings as Settings } from "$/models/DataPage/gadgets/StaticTableGadgetDescriptor/StaticTableGadgetDescriptor";
import type { ReactNode } from "react";
/** Edits the header and title display of a typed table. */
export function StaticTableGadgetSettings({
  settings,
  onChange,
}: Readonly<{
  settings: Settings;
  onChange: (settings: Settings) => void;
}>): ReactNode {
  const { showTitleControl } = useContext(GadgetSettingsContext);
  return (
    <Stack gap="sm">
      <Switch
        label={<Trans>First row is a header</Trans>}
        checked={settings.hasHeaderRow}
        onChange={(event) => {
          return onChange({
            ...settings,
            hasHeaderRow: event.currentTarget.checked,
          });
        }}
      />
      {showTitleControl}
    </Stack>
  );
}
