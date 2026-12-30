import { useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import css from "../GadgetSetup/GadgetSetup.module.css";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { MapGadgetSettings } from "$/models/DataPage/gadgets/MapGadgetDescriptor/MapGadgetDescriptor";
import type { ReactNode } from "react";

type MapSetupChoicesProps = Readonly<{
  maps: readonly AvaMap.T[];
  settings: MapGadgetSettings;
  onChange: (settings: MapGadgetSettings) => void;
  onAdded?: (announcement: string) => void;
}>;

/** Lists the saved maps that can initialize MapSetupCard. */
export function MapSetupChoices(props: MapSetupChoicesProps): ReactNode {
  const { maps, settings, onChange, onAdded } = props;
  const { t } = useLingui();
  return [...maps]
    .sort((a, b) => {
      return b.updatedAt.localeCompare(a.updatedAt);
    })
    .map((map) => {
      return (
        <Button
          key={map.id}
          variant="default"
          className={css.wrapButton}
          onClick={() => {
            onChange({ ...settings, mapId: map.id, view: { type: "saved" } });
            onAdded?.(t`${map.name} added`);
          }}
        >
          {map.name}
        </Button>
      );
    });
}
