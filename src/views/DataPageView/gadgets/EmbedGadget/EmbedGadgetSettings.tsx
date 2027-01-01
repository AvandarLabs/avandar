import { Stack } from "@mantine/core";
import { useContext } from "react";
import { GadgetSettingsContext } from "../GadgetSettingsContext";
import { EmbedAddress } from "./EmbedAddress";
import type { EmbedGadgetSettings as Settings } from "$/models/DataPage/gadgets/EmbedGadgetDescriptor/EmbedGadgetDescriptor";
import type { ReactNode } from "react";

type Props = { settings: Settings; onChange: (settings: Settings) => void };
/** Edits an embedded block and its title display. */
export function EmbedGadgetSettings({
  settings,
  onChange,
  ...rest
}: Readonly<Props>): ReactNode {
  const { showTitleControl } = useContext(GadgetSettingsContext);
  return (
    <Stack gap="sm">
      <EmbedAddress {...rest} settings={settings} onChange={onChange} />
      {showTitleControl}
    </Stack>
  );
}
