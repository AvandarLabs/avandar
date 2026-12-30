import { msg } from "@lingui/core/macro";
import { IconNumber } from "@tabler/icons-react";
import { lazy } from "react";
import { defineGadgetView } from "@/views/DataPageView/gadgets/defineGadgetView/defineGadgetView";
import { NumberGadgetWidget } from "./NumberGadgetWidget/NumberGadgetWidget";
import { NumberSetupCard } from "./NumberSetupCard/NumberSetupCard";
import type { NumberGadgetSettings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";

const Settings = lazy(async () => {
  return {
    default: (await import("./NumberGadgetSettings")).NumberGadgetSettings,
  };
});
/** The headline number view and its initial settings. */
export const NumberGadgetView = defineGadgetView<NumberGadgetSettings>({
  kind: "number",
  label: msg`Number`,
  editLabel: msg`Edit number`,
  Setup: NumberSetupCard,
  icon: IconNumber,
  defaultSettings: { query: { sql: "" } },
  defaultHeight: 120,
  minHeight: 80,
  keepsHeight: true,
  Widget: NumberGadgetWidget,
  Settings,
});
