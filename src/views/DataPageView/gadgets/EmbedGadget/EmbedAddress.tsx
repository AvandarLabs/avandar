import { Trans } from "@lingui/react/macro";
import { TextInput } from "@mantine/core";
import type { EmbedGadgetSettings } from "$/models/DataPage/gadgets/EmbedGadgetDescriptor/EmbedGadgetDescriptor";
import type { ReactNode } from "react";
/** Edits the address of embedded content. */
export function EmbedAddress({
  settings,
  onChange,
}: Readonly<{
  settings: EmbedGadgetSettings;
  onChange: (settings: EmbedGadgetSettings) => void;
}>): ReactNode {
  return (
    <TextInput
      label={<Trans>URL</Trans>}
      value={settings.url}
      onChange={(event) => {
        return onChange({ url: event.currentTarget.value });
      }}
    />
  );
}
