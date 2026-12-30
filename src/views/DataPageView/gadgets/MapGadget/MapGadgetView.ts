import { msg } from "@lingui/core/macro";
import { IconMap } from "@tabler/icons-react";
import { lazy } from "react";
import { defineGadgetView } from "../defineGadgetView/defineGadgetView";
import { MapGadgetWidget } from "./MapGadgetWidget/MapGadgetWidget";
import { MapSetupCard } from "./MapSetupCard/MapSetupCard";
import type { MapGadgetSettings } from "$/models/DataPage/gadgets/MapGadgetDescriptor/MapGadgetDescriptor";

const Settings = lazy(async () => {
  return {
    default: (await import("./MapGadgetSettings/MapGadgetSettings"))
      .MapGadgetSettings,
  };
});
/** The saved map view and its initial settings. */
export const MapGadgetView = defineGadgetView<MapGadgetSettings>({
  kind: "map",
  label: msg`Map`,
  editLabel: msg`Edit map`,
  Setup: MapSetupCard,
  icon: IconMap,
  defaultSettings: {
    view: { type: "saved" },
    showLegend: true,
    isInteractive: true,
  },
  defaultHeight: 420,
  minHeight: 240,
  Widget: MapGadgetWidget,
  Settings,
});
