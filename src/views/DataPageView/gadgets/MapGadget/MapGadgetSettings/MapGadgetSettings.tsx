import { Link } from "@avandar/ui";
import { Trans } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { useContext } from "react";
import { MapOpeningViewSelect } from "@/components/maps/MapOpeningViewSelect/MapOpeningViewSelect";
import { MapSelect } from "@/components/maps/MapSelect/MapSelect";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { GadgetSettingsContext } from "../../GadgetSettingsContext";
import { MapDisplaySwitches } from "../MapDisplaySwitches";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { MapGadgetSettings as Settings } from "$/models/DataPage/gadgets/MapGadgetDescriptor/MapGadgetDescriptor";
import type { MapViewerCamera } from "@/views/GisApp/MapViewer/MapViewer.types";
import type { AnchorHTMLAttributes, ReactNode } from "react";

const MAP_LINK_REL: Pick<AnchorHTMLAttributes<HTMLAnchorElement>, "rel"> = {
  rel: "noopener noreferrer",
};

/** Edits the source and display choices of a saved map block. */
export function MapGadgetSettings({
  settings,
  onChange,
}: Readonly<{
  settings: Settings;
  onChange: (nextSettings: Settings) => void;
}>): ReactNode {
  const { showTitleControl } = useContext(GadgetSettingsContext);
  const workspace = useCurrentWorkspace();
  const mapId = settings.mapId as AvaMap.Id | undefined;
  const link = mapId
    ? AppLinks.mapEditor({ workspaceSlug: workspace.slug, mapId })
    : undefined;
  return (
    <Stack gap="sm">
      <MapSelect
        value={mapId}
        onChange={(id) => {
          return onChange({ ...settings, mapId: id, view: { type: "saved" } });
        }}
      />
      <MapOpeningViewSelect
        mapId={mapId}
        value={settings.view as MapViewerCamera}
        onChange={(view) => {
          return onChange({ ...settings, view });
        }}
      />
      <MapDisplaySwitches {...{ settings, onChange }} />
      {showTitleControl}
      {link ? (
        <Link
          to={link.to}
          params={link.params}
          target="_blank"
          {...MAP_LINK_REL}
        >
          <Trans>Open map</Trans>
        </Link>
      ) : null}
    </Stack>
  );
}
