import { msg } from "@lingui/core/macro";
import { IconWorld } from "@tabler/icons-react";
import { lazy } from "react";
import { defineGadgetView } from "../defineGadgetView/defineGadgetView";
import { EmbedAddress } from "./EmbedAddress";
import { EmbedGadgetWidget } from "./EmbedGadgetWidget";
import type { EmbedGadgetSettings } from "$/models/DataPage/gadgets/EmbedGadgetDescriptor/EmbedGadgetDescriptor";

const Settings = lazy(async () => {
  return {
    default: (await import("./EmbedGadgetSettings")).EmbedGadgetSettings,
  };
});
/** The embedded content view for existing pages. */
export const EmbedGadgetView = defineGadgetView<EmbedGadgetSettings>({
  kind: "embed",
  label: msg`Embed`,
  icon: IconWorld,
  canAdd: false,
  defaultSettings: { url: "" },
  defaultHeight: 420,
  minHeight: 200,
  Widget: EmbedGadgetWidget,
  Setup: EmbedAddress,
  Settings,
});
