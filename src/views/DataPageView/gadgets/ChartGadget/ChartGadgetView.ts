import { GadgetSetupCard } from "../GadgetSetup/GadgetSetupCard";
import { msg } from "@lingui/core/macro";
import { IconChartBar } from "@tabler/icons-react";
import { lazy, createElement } from "react";
import { ChartGadgetWidget } from "@/views/DataPageView/gadgets/ChartGadget/ChartGadgetWidget";
import { defineGadgetView } from "@/views/DataPageView/gadgets/defineGadgetView/defineGadgetView";
import { emptyChartSettings } from "./applyDataQuestion/applyDataQuestion";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";

const SettingsForm = lazy(async () => {
  const { ChartGadgetSettings } = await import("./ChartGadgetSettings");
  return { default: ChartGadgetSettings };
});

/** The chart view and its initial, unconfigured settings. */
export const ChartGadgetView = defineGadgetView<ChartGadgetSettings>({
  kind: "chart",
  label: msg`Chart`,
  editLabel: msg`Edit chart`,
  Setup: (props) => createElement(GadgetSetupCard, { ...props, kind: "chart" }),
  icon: IconChartBar,
  defaultSettings: emptyChartSettings,
  defaultHeight: 320,
  minHeight: 160,
  Widget: ChartGadgetWidget,
  Settings: SettingsForm,
});
